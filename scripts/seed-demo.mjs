#!/usr/bin/env node
// Seeds the LemonAid 2 demo story through the public API, so it works the same
// locally and on the deployed site. Story and photos: fixtures/demo/.
//
//   node scripts/seed-demo.mjs <baseUrl> [--until <stage>] [--api <apiUrl>]
//
//   baseUrl  where the app is served, e.g. https://lemonaid-nyc.netlify.app or
//            http://localhost:5173 (Vite proxies /api). Printed links use it.
//   --api    only if the API is on another origin than the app (default: baseUrl).
//   --until  stop after this stage (default: waiting):
//              created   record opened in Spanish, letter not sent yet
//              noticed   letter sent: clock and meter running
//              claimed   landlord claimed (attempt 1) and booked a pro (Bilt prototype)
//              rejected  pro sent a reused, old after-photo: the pre-check rejects it
//              passed    a real after-photo passed: attempt 1 fixed, pending the resident
//              disputed  the resident said "Still leaking": attempt 2 open
//              waiting   attempt 2 after-photo passed: fixed, waiting for the resident (72 hours)
//
// Every run creates a new record; nothing is deleted. Invented resident, no real
// names or personal data. Never touches 311 or any government form.

/* global fetch, FormData, AbortSignal */
import console from "node:console";
import process from "node:process";
import { Blob, Buffer } from "node:buffer";
import { URL } from "node:url";
import { readFile } from "node:fs/promises";
import { randomBytes } from "node:crypto";

const STAGES = ["created", "noticed", "claimed", "rejected", "passed", "disputed", "waiting"];
const FIXTURES = new URL("../fixtures/demo/", import.meta.url);

function usage(message) {
  if (message) console.error(`Error: ${message}\n`);
  console.error("Usage: node scripts/seed-demo.mjs <baseUrl> [--until " + STAGES.join("|") + "] [--api <apiUrl>]");
  process.exit(2);
}

function parseArgs(argv) {
  const args = { base: "", api: "", until: "waiting" };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--until") args.until = argv[++i] ?? "";
    else if (a === "--api") args.api = argv[++i] ?? "";
    else if (a === "-h" || a === "--help") usage();
    else if (!args.base) args.base = a;
    else usage(`unexpected argument "${a}"`);
  }
  if (!args.base) usage("give the app's base URL");
  if (!STAGES.includes(args.until)) usage(`--until must be one of ${STAGES.join(", ")}`);
  const trim = (u) => u.replace(/\/+$/, "");
  args.base = trim(args.base);
  args.api = trim(args.api || args.base);
  for (const u of [args.base, args.api]) {
    if (!/^https?:\/\//.test(u)) usage(`"${u}" is not an http(s) URL`);
  }
  return args;
}

const { base, api, until } = parseArgs(process.argv.slice(2));
const stopAfter = (stage) => STAGES.indexOf(stage) >= STAGES.indexOf(until);

const story = JSON.parse(await readFile(new URL("story.json", FIXTURES), "utf8"));
const photo = (name) => readFile(new URL(story.photos[name], FIXTURES));

/**
 * A JPEG with a few random bytes after its end marker. Viewers ignore them, but
 * the bytes differ, so a rerun is not flagged as "this exact photo was used
 * before" (the server remembers every after-photo by its hash).
 */
function unique(jpeg) {
  return Buffer.concat([jpeg, randomBytes(16)]);
}

async function call(method, path, { json, form, token } = {}) {
  const url = `${api}/api${path}${token ? `?t=${encodeURIComponent(token)}` : ""}`;
  const init = { method, signal: AbortSignal.timeout(60_000) };
  if (json !== undefined) {
    init.headers = { "content-type": "application/json" };
    init.body = JSON.stringify(json);
  } else if (form) {
    init.body = form;
  }
  let res;
  try {
    res = await fetch(url, init);
  } catch (err) {
    throw new Error(`${method} ${url} failed: ${err.message}. Is the app running?`, { cause: err });
  }
  const text = await res.text();
  let body;
  try {
    body = text ? JSON.parse(text) : {};
  } catch {
    throw new Error(`${method} ${url} returned ${res.status} and no JSON (is ${api} the API?): ${text.slice(0, 120)}`);
  }
  if (!res.ok) throw new Error(`${method} ${url} returned ${res.status}: ${body.error ?? text.slice(0, 200)}`);
  return body;
}

function imageForm(bytes, filename, fields = {}) {
  const form = new FormData();
  for (const [k, v] of Object.entries(fields)) form.append(k, v);
  form.append("image", new Blob([bytes], { type: "image/jpeg" }), filename);
  return form;
}

function afterPhoto(id, token, bytes, capturedAt) {
  return call("POST", `/issues/${id}/after-photo`, {
    token,
    form: imageForm(bytes, "after.jpg", { capturedAt }),
  });
}

const tokenOf = (link) => new URL(link, base).searchParams.get("t");
const step = (text) => console.log(`- ${text}`);

let links;
let state;
try {
  const health = await call("GET", "/health");
  const mocks = Object.entries(health.mock ?? {})
    .map(([k, v]) => `${k} ${v ? "mock" : "live"}`)
    .join(", ");
  console.log(`Seeding the demo story on ${base}${api !== base ? ` (API ${api})` : ""}. Services: ${mocks || "unknown"}.`);

  const before = await call("POST", "/photos", { form: imageForm(await photo("before"), "before.jpg") });
  const created = await call("POST", "/issues", {
    json: {
      address: story.address,
      unit: story.unit,
      lang: story.lang,
      monthlyRentUsd: story.monthlyRentUsd,
      detected: story.detected,
      beforePhotoUrl: before.url,
    },
  });
  links = { tenantUrl: created.tenantUrl, landlordUrl: created.landlordUrl, proUrl: created.proUrl };
  const id = created.issue.id;
  const landlord = tokenOf(links.landlordUrl);
  const pro = tokenOf(links.proUrl);
  state = created.issue;
  step(`Record opened in Spanish for Apt ${story.unit}, ${story.address}: leak under the kitchen sink.`);

  if (!stopAfter("created")) {
    state = (await call("POST", `/issues/${id}/notice`, { json: {} })).issue;
    step("Letter sent to the landlord: the repair clock and the abatement meter start.");
  }

  if (!stopAfter("noticed")) {
    state = (await call("POST", `/issues/${id}/claim`, { token: landlord, json: {} })).issue;
    step("Landlord claimed the repair from the link. Attempt 1 started.");
    state = (await call("POST", `/issues/${id}/book-pro`, { token: landlord, json: {} })).issue;
    step("Landlord booked a pro through Bilt (prototype).");
  }

  if (!stopAfter("claimed")) {
    // The resident's own before photo, re-sent two days later: reused and not fresh.
    const twoDaysAgo = new Date(Date.now() - 2 * 24 * 3600 * 1000).toISOString();
    state = (await afterPhoto(id, pro, await photo("before"), twoDaysAgo)).issue;
    const pc = state.attempts.at(-1)?.precheck;
    if (pc?.pass !== false) throw new Error("expected the pre-check to reject the reused photo, but it did not");
    step(`Pro sent a reused, two-day-old photo as "after". Pre-check rejected it (reused: ${pc.reused}, fresh: ${pc.fresh}).`);
  }

  if (!stopAfter("rejected")) {
    state = (await afterPhoto(id, pro, unique(await photo("attempt1Pass")), new Date().toISOString())).issue;
    assertPassed(state, 1);
    step("Pro sent a real after-photo of the new valve. Pre-check passed: fixed, pending the resident.");
  }

  if (!stopAfter("passed")) {
    state = (await call("POST", `/issues/${id}/still-leaking`, { json: {} })).issue;
    step('Resident tapped "Still leaking". Attempt 2 started.');
  }

  if (!stopAfter("disputed")) {
    state = (await afterPhoto(id, pro, unique(await photo("attempt2Pass")), new Date().toISOString())).issue;
    assertPassed(state, 2);
    step("Pro sent the attempt 2 after-photo. Pre-check passed: fixed, waiting for the resident (72 hours).");
  }
} catch (err) {
  console.error(`\nStopped: ${err.message}`);
  if (links) printLinks();
  process.exit(1);
}

printLinks();

function assertPassed(issue, n) {
  const pc = issue.attempts.at(-1)?.precheck;
  if (issue.status === "fixed_pending" && pc?.pass) {
    if (pc.reasons?.some((r) => r.startsWith("AI check unavailable"))) {
      console.log("  (the AI check was unavailable, so this pass is marked estimated on screen)");
    }
    return;
  }
  const reasons = (pc?.reasons ?? []).map((r) => `    ${r}`).join("\n");
  throw new Error(`the attempt ${n} after-photo did not pass the pre-check:\n${reasons}`);
}

function printLinks() {
  const full = (path) => new URL(path, `${base}/`).toString();
  console.log(`\nStatus: ${state?.status ?? "unknown"}, attempt ${state?.attempts?.length ?? 0}.`);
  console.log(`Tenant (Spanish):  ${full(links.tenantUrl)}`);
  console.log(`Landlord:          ${full(links.landlordUrl)}`);
  console.log(`Pro:               ${full(links.proUrl)}`);
  console.log("Address checks (open once before filming to warm the cache):");
  for (const q of story.addressChecks ?? []) console.log(`  ${full(`/address?q=${encodeURIComponent(q)}`)}`);
  console.log("\nThe landlord and pro links are secrets for this record: share them only with the teammate filming that phone.");
}
