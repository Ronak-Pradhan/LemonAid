// AI pre-check for proof of repair (F3). Two checks are local and exact
// (fresh: taken in the last 10 minutes; reused: same bytes as a stored photo).
// Two come from a vision model comparing before and after (same spot, problem
// gone). If the model is off or fails, the model half comes from a fixture and
// the reasons say "AI check unavailable, estimated".
import { createHash } from "node:crypto";
import type { Category, PrecheckResult } from "../../../../shared/contract.ts";
import { CATEGORY_LABELS } from "../../../../shared/contract.ts";
import { fixture } from "../mock.ts";
import { VISION_TIMEOUT_MS, VisionUnavailableError, visionJson, type VisionImage } from "./vision.ts";

export const FRESH_MINUTES = 10;
export const AI_UNAVAILABLE = "AI check unavailable, estimated";

export type PrecheckDeps = {
  now?: () => Date;
  /** True if a photo with this SHA-256 (hex) was stored before. See hasPhotoHash. */
  isKnownPhoto?: (sha256: string) => Promise<boolean>;
  vision?: (prompt: string, schema: object, images: VisionImage[]) => Promise<unknown>;
  timeoutMs?: number;
};

type VisionVerdict = { sameSpot: boolean; sameSpotReason: string; problemGone: boolean; problemReason: string };

export const PRECHECK_SCHEMA = {
  type: "object",
  properties: {
    sameSpot: { type: "boolean" },
    sameSpotReason: { type: "string" },
    problemGone: { type: "boolean" },
    problemReason: { type: "string" },
  },
  required: ["sameSpot", "sameSpotReason", "problemGone", "problemReason"],
  additionalProperties: false,
} as const;

export function sha256Hex(bytes: Uint8Array): string {
  return createHash("sha256").update(bytes).digest("hex");
}

/** Store key that remembers a photo by its hash (written by the after-photo route). */
export const photoHashKey = (sha256: string) => `photohash/${sha256}`;

type JsonBackend = {
  getJSON<T>(key: string): Promise<T | null>;
  setJSON(key: string, value: unknown): Promise<void>;
};

export async function hasPhotoHash(backend: JsonBackend, sha256: string): Promise<boolean> {
  return (await backend.getJSON(photoHashKey(sha256))) !== null;
}

export async function rememberPhotoHash(backend: JsonBackend, sha256: string, url: string, now = new Date()) {
  await backend.setJSON(photoHashKey(sha256), { url, at: now.toISOString() });
}

/** Image type from the first bytes; JPEG if unsure. */
export function sniffMime(bytes: Uint8Array): string {
  if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return "image/png";
  if (bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[8] === 0x57 && bytes[9] === 0x45) return "image/webp";
  return "image/jpeg";
}

function prompt(category: Category): string {
  return [
    "You check proof of repair for an apartment in New York City.",
    `Image 1 is the BEFORE photo the resident took of a problem (type: ${CATEGORY_LABELS[category]}).`,
    "Image 2 is the AFTER photo the landlord or repair pro says shows the repair.",
    "sameSpot: true only if image 2 clearly shows the same place as image 1 (same wall, ceiling, pipe, fixture or appliance).",
    "A different angle, zoom or light is fine. A different room, a stock photo, or a photo that does not show the area is false.",
    "problemGone: true only if the problem visible in image 1 is no longer visible in image 2.",
    "If image 2 is too dark or blurry to tell, problemGone is false.",
    "sameSpotReason and problemReason: one short, plain sentence each that a resident reading in a second language can follow.",
    'In those sentences say "the before photo" and "the after photo", never "image 1" or "image 2".',
  ].join("\n");
}

function isVerdict(v: unknown): v is VisionVerdict {
  const o = v as Record<string, unknown> | null;
  return (
    !!o &&
    typeof o.sameSpot === "boolean" &&
    typeof o.problemGone === "boolean" &&
    typeof o.sameSpotReason === "string" &&
    typeof o.problemReason === "string"
  );
}

function withTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(`vision timed out after ${ms} ms`)), ms);
  });
  return Promise.race([p, timeout]).finally(() => clearTimeout(timer));
}

const sentence = (s: string) => {
  const t = s.trim();
  return t && !/[.!?]$/.test(t) ? `${t}.` : t;
};

export async function precheck(
  before: Uint8Array,
  after: Uint8Array,
  category: Category,
  afterMeta: { capturedAt: string },
  deps: PrecheckDeps = {},
): Promise<PrecheckResult> {
  const now = (deps.now ?? (() => new Date()))();
  const captured = Date.parse(afterMeta.capturedAt);
  const fresh = Number.isFinite(captured) && Math.abs(now.getTime() - captured) <= FRESH_MINUTES * 60 * 1000;

  const afterSha = sha256Hex(after);
  const reused =
    (before.length > 0 && sha256Hex(before) === afterSha) || (await (deps.isKnownPhoto?.(afterSha) ?? false));

  let sameSpot: boolean;
  let problemGone: boolean;
  let estimated = false;
  let sameSpotNote = "";
  let problemNote = "";
  if (before.length === 0) {
    sameSpot = false;
    problemGone = false;
    sameSpotNote = "We could not find the before photo, so the two photos could not be compared.";
  } else {
    const vision = deps.vision ?? visionJson;
    try {
      const images: VisionImage[] = [before, after].map((b) => ({
        mime: sniffMime(b),
        base64: Buffer.from(b).toString("base64"),
      }));
      const out = await withTimeout(vision(prompt(category), PRECHECK_SCHEMA, images), deps.timeoutMs ?? VISION_TIMEOUT_MS);
      if (!isVerdict(out)) throw new Error(`vision returned an unexpected shape: ${JSON.stringify(out).slice(0, 200)}`);
      sameSpot = out.sameSpot;
      problemGone = out.problemGone;
      sameSpotNote = sameSpot
        ? `Same spot as the before photo. ${sentence(out.sameSpotReason)}`
        : `This does not look like the same spot as the before photo. ${sentence(out.sameSpotReason)}`;
      problemNote = problemGone
        ? `The problem looks fixed. ${sentence(out.problemReason)}`
        : `The problem still looks visible. ${sentence(out.problemReason)}`;
    } catch (err) {
      if (!(err instanceof VisionUnavailableError)) console.warn("precheck: vision failed, using fixture:", err);
      const est = fixture<{ sameSpot: boolean; problemGone: boolean }>("ai/precheck.json");
      sameSpot = est.sameSpot;
      problemGone = est.problemGone;
      estimated = true;
    }
  }

  const pass = sameSpot && problemGone && !reused && fresh;
  // What to fix comes first; then what passed.
  const checks: [ok: boolean, text: string][] = [
    [sameSpot, sameSpotNote],
    [problemGone, problemNote],
    [!reused, reused ? "This exact photo was used before. Take a new photo of the repair." : "New photo, not used before."],
    [
      fresh,
      fresh ? "Taken in the last 10 minutes." : "This photo was not taken in the last 10 minutes. Take a new one now with the camera.",
    ],
  ];
  const reasons = [
    ...(estimated ? [AI_UNAVAILABLE] : []),
    ...checks.filter(([ok, t]) => !ok && t).map(([, t]) => t),
    ...checks.filter(([ok, t]) => ok && t).map(([, t]) => t),
  ];
  return { sameSpot, problemGone, reused, fresh, pass, reasons };
}
