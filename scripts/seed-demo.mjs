#!/usr/bin/env node
// Seeds the LemonAid 2 demo story through the public API, so it works the same
// locally and on the deployed site. Story and photos: fixtures/demo/.
//
//   node scripts/seed-demo.mjs <baseUrl> [--story plumbing|heat] [--until <stage>] [--backdate-hours <n>] [--api <apiUrl>]
//
//   baseUrl  where the app is served, e.g. https://lemonaid-nyc.netlify.app or
//            http://localhost:5173 (Vite proxies /api). Printed links use it.
//   --api    only if the API is on another origin than the app (default: baseUrl).
//   --story  plumbing (default, fixtures/demo/story.json: a leak under the sink) or
//            heat (fixtures/demo/story-heat.json: the thermostat reads 65F in the
//            daytime, below NYC's 68F minimum; the after-photo reads 69F).
//   --until  stop after this stage (default: waiting):
//              created   record opened in Spanish, letter not sent yet
//              noticed   letter sent: clock and meter running
//              claimed   landlord claimed (attempt 1) and booked a pro (Bilt prototype)
//              rejected  landlord sent a photo with the problem still visible: the pre-check rejects it
//              passed    a real after-photo passed: attempt 1 fixed, pending the resident
//              disputed  the resident said "Still leaking": attempt 2 open
//              waiting   attempt 2 after-photo passed: fixed, waiting for the resident (72 hours)
//   --backdate-hours  how long ago the story started (default 72; 0 = everything "now").
//            The public API stamps every step "now", so without this the clock reads
//            0 min and the meter $0. The script spreads the hours over the gaps between
//            stages (see GAP_WEIGHT) through POST /api/demo/backdate/:id, then runs the
//            last stage now. So the stage you stop at always holds: a "passed" or
//            "waiting" fix is minutes old, with its full 72 hours for the resident.
//            The only limit: a fix waits less than 72 hours before the resident's
//            "Still leaking" (else it would close as not disputed); the script checks.
//            Needs DEMO_SECRET in the environment (same value as the server's).
//            Backdated records show the "Demo data" badge.
//
// Every run creates a new record; nothing is deleted. Invented resident, no real
// names or personal data. Never touches 311 or any government form.
//
// Retries: a busy model (the AI check came back "unavailable", e.g. a 429 or 5xx
// from the model) or a 429/5xx/network error from the app starts the story over
// with a new record, up to 3 runs. A real "did not pass" verdict stops at once.

/* global fetch, FormData, AbortSignal, setTimeout */
import console from "node:console";
import process from "node:process";
import { Blob } from "node:buffer";
import { URL } from "node:url";
import { readFile } from "node:fs/promises";

const STAGES = ["created", "noticed", "claimed", "rejected", "passed", "disputed", "waiting"];
/**
 * Share of --backdate-hours that passes before each stage (normalized over the
 * stages a run does). With 72 hours and --until waiting: letter about 1.5 h after
 * the report, claim 25 h later, a rejected photo 18 h after that, the real photo
 * 2 h later, "Still leaking" 18 h after the fix, attempt 2 passes 7 h later (now).
 */
const GAP_WEIGHT = { noticed: 0.02, claimed: 0.35, rejected: 0.25, passed: 0.03, disputed: 0.25, waiting: 0.1 };
const DISPUTE_WINDOW_HOURS = 72;
const MAX_RUNS = 3;
const RETRYABLE_STATUS = new Set([429, 500, 502, 503, 504]);
const AI_UNAVAILABLE = "AI check unavailable";
const FIXTURES = new URL("../fixtures/demo/", import.meta.url);
const STORIES = { plumbing: "story.json", heat: "story-heat.json" };

function usage(message) {
  if (message) console.error(`Error: ${message}\n`);
  console.error(
    "Usage: node scripts/seed-demo.mjs <baseUrl> [--story " + Object.keys(STORIES).join("|") + "] [--until " + STAGES.join("|") + "] [--backdate-hours <n>] [--api <apiUrl>]",
  );
  process.exit(2);
}

function parseArgs(argv) {
  const args = { base: "", api: "", until: "waiting", backdateHours: 72, story: "plumbing" };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--until") args.until = argv[++i] ?? "";
    else if (a === "--backdate-hours") args.backdateHours = Number(argv[++i] ?? "x");
    else if (a === "--api") args.api = argv[++i] ?? "";
    else if (a === "--story") args.story = argv[++i] ?? "";
    else if (a === "-h" || a === "--help") usage();
    else if (!args.base) args.base = a;
    else usage(`unexpected argument "${a}"`);
  }
  if (!args.base) usage("give the app's base URL");
  if (!STAGES.includes(args.until)) usage(`--until must be one of ${STAGES.join(", ")}`);
  if (!STORIES[args.story]) usage(`--story must be one of ${Object.keys(STORIES).join(", ")}`);
  if (!Number.isFinite(args.backdateHours) || args.backdateHours < 0) usage("--backdate-hours must be 0 or more");
  const trim = (u) => u.replace(/\/+$/, "");
  args.base = trim(args.base);
  args.api = trim(args.api || args.base);
  for (const u of [args.base, args.api]) {
    if (!/^https?:\/\//.test(u)) usage(`"${u}" is not an http(s) URL`);
  }
  return args;
}

const { base, api, until, backdateHours, story: storyName } = parseArgs(process.argv.slice(2));
const stopAfter = (stage) => STAGES.indexOf(stage) >= STAGES.indexOf(until);
const demoSecret = process.env.DEMO_SECRET ?? "";
if (backdateHours > 0 && !demoSecret) {
  usage("backdating needs DEMO_SECRET in the environment (the server's value), or pass --backdate-hours 0");
}

/** Hours to move the record back right before each stage, so that stage happens "now". */
function backdatePlan() {
  const done = STAGES.slice(1, STAGES.indexOf(until) + 1);
  const total = done.reduce((sum, st) => sum + GAP_WEIGHT[st], 0);
  const plan = Object.fromEntries(done.map((st) => [st, total ? (backdateHours * GAP_WEIGHT[st]) / total : 0]));
  // Before "Still leaking", attempt 1's fix is pending: it must not reach 72 hours.
  if ((plan.disputed ?? 0) >= DISPUTE_WINDOW_HOURS - 1) {
    const most = Math.floor(((DISPUTE_WINDOW_HOURS - 1) * total) / GAP_WEIGHT.disputed) - 1;
    usage(`--backdate-hours ${backdateHours} would close attempt 1 as not disputed before "Still leaking"; use at most ${most}`);
  }
  return plan;
}
const plan = backdatePlan();

/** A busy model or app: worth starting the story over. Any other error stops. */
class TransientError extends Error {}

const story = JSON.parse(await readFile(new URL(STORIES[storyName], FIXTURES), "utf8"));
const photo = (name) => readFile(new URL(story.photos[name], FIXTURES));

async function call(method, path, { json, form, token, headers } = {}) {
  const url = `${api}/api${path}${token ? `?t=${encodeURIComponent(token)}` : ""}`;
  const init = { method, signal: AbortSignal.timeout(60_000), headers: { ...headers } };
  if (json !== undefined) {
    init.headers["content-type"] = "application/json";
    init.body = JSON.stringify(json);
  } else if (form) {
    init.body = form;
  }
  let res;
  try {
    res = await fetch(url, init);
  } catch (err) {
    throw new TransientError(`${method} ${url} failed: ${err.message}. Is the app running?`, { cause: err });
  }
  const text = await res.text();
  let body;
  try {
    body = text ? JSON.parse(text) : {};
  } catch {
    throw new Error(`${method} ${url} returned ${res.status} and no JSON (is ${api} the API?): ${text.slice(0, 120)}`);
  }
  if (!res.ok) {
    const Err = RETRYABLE_STATUS.has(res.status) ? TransientError : Error;
    throw new Err(`${method} ${url} returned ${res.status}: ${body.error ?? text.slice(0, 200)}`);
  }
  return body;
}

/** Moves the record `hours` into the past (demo-only route, see netlify/server/routes/demo.ts). */
async function backdate(id, hours) {
  if (!(hours > 0)) return;
  state = (await call("POST", `/demo/backdate/${id}`, { json: { hours }, headers: { authorization: `Bearer ${demoSecret}` } })).issue;
}

/** Before creating anything: the backdate route is there and takes our secret. */
async function checkBackdate() {
  try {
    await call("POST", "/demo/backdate/seed-preflight", { json: { hours: 1 }, headers: { authorization: `Bearer ${demoSecret}` } });
  } catch (err) {
    if (/ 404: We couldn't find/.test(err.message)) return; // route is on, secret accepted, no such record
    if (/ 404/.test(err.message)) throw new Error("the server has no backdate route: set DEMO_SECRET on the server (or pass --backdate-hours 0)", { cause: err });
    if (/ 401/.test(err.message)) throw new Error("the server refused DEMO_SECRET: use the same value as the server's", { cause: err });
    throw err;
  }
}

/** The AI check did not run (model busy or failing): the on-screen result would say "estimated". */
function assertModelRan(issue, what) {
  const pc = issue.attempts.at(-1)?.precheck;
  if (pc?.reasons?.some((r) => r.startsWith(AI_UNAVAILABLE))) {
    throw new TransientError(`the AI check was unavailable for ${what} (model busy or failing), so it showed an estimate`);
  }
}

function imageForm(bytes, filename, fields = {}) {
  const form = new FormData();
  for (const [k, v] of Object.entries(fields)) form.append(k, v);
  form.append("image", new Blob([bytes], { type: "image/jpeg" }), filename);
  return form;
}

/** The landlord sends the after-photo from their link (the only role that can). */
function afterPhoto(id, landlordToken, bytes) {
  return call("POST", `/issues/${id}/after-photo`, { token: landlordToken, form: imageForm(bytes, "after.jpg") });
}

const tokenOf = (link) => new URL(link, base).searchParams.get("t");
const step = (text) => console.log(`- ${text}`);

let links;
let state;

async function seedOnce() {
  links = undefined;
  state = undefined;
  const health = await call("GET", "/health");
  const mocks = Object.entries(health.mock ?? {})
    .map(([k, v]) => `${k} ${v ? "mock" : "live"}`)
    .join(", ");
  console.log(`Seeding the demo story on ${base}${api !== base ? ` (API ${api})` : ""}. Services: ${mocks || "unknown"}.`);
  if (backdateHours > 0) await checkBackdate();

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
  links = { tenantUrl: created.tenantUrl, landlordUrl: created.landlordUrl };
  const id = created.issue.id;
  const landlord = tokenOf(links.landlordUrl);
  state = created.issue;
  step(`Record opened in Spanish for Apt ${story.unit}, ${story.address}: ${story.problem}.`);

  if (!stopAfter("created")) {
    await backdate(id, plan.noticed);
    state = (await call("POST", `/issues/${id}/notice`, { json: {} })).issue;
    step("Letter sent to the landlord: the repair clock and the abatement meter start.");
  }

  if (!stopAfter("noticed")) {
    await backdate(id, plan.claimed);
    state = (await call("POST", `/issues/${id}/claim`, { token: landlord, json: {} })).issue;
    step("Landlord claimed the repair from the link. Attempt 1 started.");
    state = (await call("POST", `/issues/${id}/book-pro`, { token: landlord, json: {} })).issue;
    step("Landlord booked a pro through Bilt (prototype).");
  }

  if (!stopAfter("claimed")) {
    await backdate(id, plan.rejected);
    // The same spot with the problem still in it (the resident's before photo, sent
    // as "after"): the AI check rejects it because the problem is still visible.
    state = (await afterPhoto(id, landlord, await photo("before"))).issue;
    assertModelRan(state, "the photo with the problem still visible");
    const pc = state.attempts.at(-1)?.precheck;
    if (pc?.pass !== false) throw new Error("expected the pre-check to reject the photo with the problem still visible, but it did not");
    step(`Landlord sent a photo with the problem still visible. Pre-check rejected it (same spot: ${pc.sameSpot}, problem gone: ${pc.problemGone}).`);
  }

  if (!stopAfter("rejected")) {
    await backdate(id, plan.passed);
    state = (await afterPhoto(id, landlord, await photo("attempt1Pass"))).issue;
    assertPassed(state, 1);
    step(`Landlord sent the after-photo: ${story.fix}. Pre-check passed: fixed, pending the resident.`);
  }

  if (!stopAfter("passed")) {
    await backdate(id, plan.disputed);
    state = (await call("POST", `/issues/${id}/still-leaking`, { json: {} })).issue;
    step('Resident tapped "Still leaking". Attempt 2 started.');
  }

  if (!stopAfter("disputed")) {
    await backdate(id, plan.waiting);
    state = (await afterPhoto(id, landlord, await photo("attempt2Pass"))).issue;
    assertPassed(state, 2);
    step("Landlord sent the attempt 2 after-photo. Pre-check passed: fixed, waiting for the resident (72 hours).");
  }
}

for (let run = 1; ; run++) {
  try {
    await seedOnce();
    break;
  } catch (err) {
    if (err instanceof TransientError && run < MAX_RUNS) {
      const wait = 20 * run;
      console.log(`\n  Busy, not a verdict: ${err.message}.`);
      console.log(`  Starting over with a new record in ${wait} s (run ${run + 1} of ${MAX_RUNS}). The half-done record is left as is.\n`);
      await new Promise((r) => setTimeout(r, wait * 1000));
      continue;
    }
    console.error(`\nStopped: ${err.message}`);
    if (links) printLinks();
    process.exit(1);
  }
}

printLinks();

function assertPassed(issue, n) {
  assertModelRan(issue, `the attempt ${n} after-photo`);
  const pc = issue.attempts.at(-1)?.precheck;
  if (issue.status === "fixed_pending" && pc?.pass) return;
  const reasons = (pc?.reasons ?? []).map((r) => `    ${r}`).join("\n");
  throw new Error(`the attempt ${n} after-photo did not pass the pre-check:\n${reasons}`);
}

function printLinks() {
  const full = (path) => new URL(path, `${base}/`).toString();
  const sinceNotice = state?.clock?.sinceNoticeHours;
  const clock = sinceNotice ? `, letter sent ${Math.round(sinceNotice)} hours ago (Demo data)` : "";
  console.log(`\nStatus: ${state?.status ?? "unknown"}, attempt ${state?.attempts?.length ?? 0}${clock}.`);
  console.log(`Tenant (Spanish):  ${full(links.tenantUrl)}`);
  console.log(`Landlord:          ${full(links.landlordUrl)}`);
  console.log("Address checks (open once before filming to warm the cache):");
  for (const q of story.addressChecks ?? []) console.log(`  ${full(`/address?q=${encodeURIComponent(q)}`)}`);
  console.log("\nThe landlord link is a secret for this record: share it only with the teammate filming that phone.");
}
