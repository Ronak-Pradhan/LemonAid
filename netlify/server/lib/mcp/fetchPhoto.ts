// Bilt P6: downloads the photo an AI agent attached to a repair (photo_url).
// The URL comes from outside, so this is careful: https only (http only for
// localhost in tests), no private or internal addresses, no redirects, images
// only, 8 MB at most, 10 seconds at most.
import { lookup } from "node:dns/promises";
import { isIP } from "node:net";
import { ActionError } from "../issues.ts";

export const MAX_PHOTO_BYTES = 8 * 1024 * 1024;
const TIMEOUT_MS = 10_000;
const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif", "image/heic", "image/heif"];

export type FetchedPhoto = { bytes: Uint8Array; contentType: string };

const BAD_URL = "photo_url must be a public https link to a JPEG, PNG or WebP photo.";

/** True for loopback, private, link-local, CGNAT, multicast and other non-public addresses. */
export function isPrivateAddress(ip: string): boolean {
  const v = isIP(ip);
  if (v === 4) {
    const [a, b] = ip.split(".").map(Number);
    return (
      a === 0 || a === 10 || a === 127 || a >= 224 ||
      (a === 100 && b >= 64 && b <= 127) ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      (a === 198 && (b === 18 || b === 19))
    );
  }
  if (v === 6) {
    const x = ip.toLowerCase();
    if (x === "::" || x === "::1") return true;
    const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/.exec(x);
    if (mapped) return isPrivateAddress(mapped[1]);
    return /^(fc|fd|fe8|fe9|fea|feb|ff)/.test(x);
  }
  return true;
}

export type FetchPhotoDeps = {
  fetch?: typeof fetch;
  resolve?: (host: string) => Promise<string[]>;
  /** Tests only: lets http://127.0.0.1 through. */
  allowLocal?: boolean;
};

async function resolveAll(host: string): Promise<string[]> {
  return (await lookup(host, { all: true })).map((r) => r.address);
}

/** Downloads one public image. Throws a 400 ActionError with a plain message the agent can relay. */
export async function fetchPhoto(raw: string, deps: FetchPhotoDeps = {}): Promise<FetchedPhoto> {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new ActionError(400, BAD_URL);
  }
  const local = deps.allowLocal === true;
  if (url.protocol !== "https:" && !(local && url.protocol === "http:")) throw new ActionError(400, BAD_URL);
  if (url.username || url.password) throw new ActionError(400, BAD_URL);

  const host = url.hostname.replace(/^\[|\]$/g, "");
  if (!local) {
    const addresses = isIP(host) ? [host] : await (deps.resolve ?? resolveAll)(host).catch(() => []);
    if (addresses.length === 0 || addresses.some(isPrivateAddress)) throw new ActionError(400, BAD_URL);
  }

  const doFetch = deps.fetch ?? fetch;
  let res: Response;
  try {
    res = await doFetch(url, { redirect: "error", signal: AbortSignal.timeout(TIMEOUT_MS) });
  } catch {
    throw new ActionError(400, "We couldn't download that photo. Check that the link opens without signing in.");
  }
  if (!res.ok) throw new ActionError(400, `We couldn't download that photo (HTTP ${res.status}).`);
  const contentType = (res.headers.get("content-type") ?? "").split(";")[0].trim().toLowerCase();
  if (!IMAGE_TYPES.includes(contentType)) throw new ActionError(400, BAD_URL);
  const declared = Number(res.headers.get("content-length") ?? 0);
  if (declared > MAX_PHOTO_BYTES) throw new ActionError(400, "That photo is too large (8 MB max).");

  // Read with a running cap, so a server that lies about its length cannot fill memory.
  const reader = res.body?.getReader();
  if (!reader) throw new ActionError(400, "We couldn't download that photo.");
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > MAX_PHOTO_BYTES) {
      await reader.cancel();
      throw new ActionError(400, "That photo is too large (8 MB max).");
    }
    chunks.push(value);
  }
  if (total === 0) throw new ActionError(400, "That photo link returned an empty file.");
  const bytes = new Uint8Array(total);
  let at = 0;
  for (const c of chunks) {
    bytes.set(c, at);
    at += c.byteLength;
  }
  return { bytes, contentType };
}
