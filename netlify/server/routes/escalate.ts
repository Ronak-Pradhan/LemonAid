import { Router } from "express";
import { randomUUID, timingSafeEqual } from "node:crypto";
import { isMock } from "../lib/mock.ts";
import { projectFile } from "../lib/paths.ts";
import { hub } from "../lib/realtime.ts";
import { getStore } from "../lib/store.ts";
import { openLive311, openPortal311, portalEnabled, recording, replay311, replayUrl, stepText } from "../lib/string/run311.ts";
import { HEAT_KINDS, HEAT_TIMES, type Contact } from "../lib/string/portal311.ts";
import { CATEGORIES, CATEGORY_LABELS, type RepairIssue } from "../../../shared/contract.ts";

type ComplaintDetails = Pick<RepairIssue, "address" | "unit" | "category"> & { description?: string; contact?: Contact; heatKind?: string; heatTime?: string; lang?: string };

/** English only: the 311 form is in English, so never type the tenant-language label. */
const describe = (issue: RepairIssue) =>
  issue.detected
    .map((d) => (issue.lang === "en" ? [d.label_en ?? d.label, d.evidence_en ?? d.evidence] : [d.label_en ?? CATEGORY_LABELS[d.category], d.evidence_en]).filter(Boolean).join(": "))
    .join(". ").slice(0, 900) || undefined;

/** Contact details go only to the portal form: trimmed, length-checked, never stored. */
function contactOf(raw: unknown): Contact | undefined | null {
  if (raw === undefined || raw === null) return undefined;
  if (typeof raw !== "object") return null;
  const c = raw as Record<string, unknown>;
  const out: Contact = {};
  for (const k of ["firstName", "lastName", "phone", "email", "ownerFirstName", "ownerLastName", "ownerPhone", "name", "ownerName"] as const) {
    if (c[k] === undefined || c[k] === "") continue;
    if (typeof c[k] !== "string" || (c[k] as string).length > 120) return null;
    out[k] = (c[k] as string).trim();
  }
  if (out.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(out.email)) return null;
  for (const phone of [out.phone, out.ownerPhone]) if (phone && !/^[\d\s()+.-]{7,20}$/.test(phone)) return null;
  return out;
}

function complaintDetails(raw: unknown, issue: RepairIssue): ComplaintDetails | null {
  if (raw === undefined) {
    return { address: issue.address, unit: issue.unit, category: issue.category, description: describe(issue) };
  }
  if (!raw || typeof raw !== "object") return null;

  const d = raw as Record<string, unknown>;

  if (
    typeof d.address !== "string" ||
    !d.address.trim() ||
    d.address.length > 200 ||
    typeof d.unit !== "string" ||
    d.unit.length > 40 ||
    !CATEGORIES.includes(d.category as RepairIssue["category"])
  ) return null;

  const contact = contactOf(d.contact);
  if (contact === null) return null;
  const heatKind = typeof d.heatKind === "string" && (HEAT_KINDS as readonly string[]).includes(d.heatKind) ? d.heatKind : undefined;
  const heatTime = typeof d.heatTime === "string" && (HEAT_TIMES as readonly string[]).includes(d.heatTime) ? d.heatTime : undefined;
  return {
    address: d.address.trim(),
    unit: d.unit.trim(),
    category: d.category as RepairIssue["category"],
    description: describe(issue),
    contact,
    heatKind,
    heatTime,
    lang: issue.lang,
  };
}

// projectFile, not process.cwd(): the Netlify bundle runs from another directory.
const fixtureDir = projectFile("fixtures/string");
const endpoint = "/issues/:id/escalate";

const DEMO_KEYS = ["address", "unit", "firstName", "lastName", "phone", "email", "ownerFirstName", "ownerLastName", "ownerPhone", "heatKind", "heatTime"] as const;
const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "::1", "[::1]"]);

/** On a deploy, the presenter's browser proves itself with NYC311_DEMO_KEY (from a ?demo= link). */
function demoKeyMatches(key: unknown): boolean {
  const expected = process.env.NYC311_DEMO_KEY ?? "";
  // Any non-empty key works (the team uses a short one for the demo); a longer key keeps strangers out.
  if (!expected || typeof key !== "string") return false;
  const a = Buffer.from(key);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

/**
 * Demo autofill for the 311 page. Values live only in the presenter's local .env
 * (NYC311_DEMO, a JSON object, or a Netlify env var) and are served only to a browser
 * on this machine or one holding the demo key. Never commit the values.
 */
export function demoPrefill(hostname: string, key?: unknown): Partial<Record<(typeof DEMO_KEYS)[number], string>> | undefined {
  const raw = process.env.NYC311_DEMO;
  if (!raw || !(LOCAL_HOSTS.has(hostname) || demoKeyMatches(key))) return undefined;
  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const out: Partial<Record<(typeof DEMO_KEYS)[number], string>> = {};
    for (const k of DEMO_KEYS) if (typeof parsed[k] === "string" && (parsed[k] as string).length <= 200) out[k] = (parsed[k] as string).trim();
    return Object.keys(out).length ? out : undefined;
  } catch {
    return undefined;
  }
}
type Session = { runId: string; liveViewUrl: string };

export function createEscalateRouter(storeFor = getStore, publish = hub.publish) {
  const router = Router();
  const starting = new Map<string, Promise<Session>>();
  const active = new Map<string, Session>();

  // T2 identifies landlord and pro links by the presence of a token.
  router.use(endpoint, (req, res, next) => {
    res.set("Cache-Control", "no-store");
    if ("t" in req.query || req.body?.token || req.body?.t) {
      res.status(403).json({ error: "Open this session from your tenant repair record." });
    } else next();
  });

  router.get(endpoint, async (req, res) => {
    const issue = await (await storeFor()).getIssue(String(req.params.id));
    if (!issue) return void res.status(404).json({ error: "Repair record not found." });
    const run = issue.escalation;
    const replay = run?.runId.startsWith("replay-");
    const liveViewUrl = run && (replay ? replayUrl(issue.id, run.runId) : active.get(issue.id)?.liveViewUrl);
    const start = issue.events.findLastIndex(e => e.kind === "string.started");
    res.json({
      lang: issue.lang, mode: isMock("string") ? "replay" : "live", portal: !isMock("string") && portalEnabled(),
      demo: !isMock("string") && portalEnabled() ? demoPrefill(req.hostname, req.get("x-lemonaid-demo")) : undefined,
      session: run && { ...run, liveViewUrl, mode: replay ? "replay" : "live",
        interrupted: !run.stoppedAt && !active.has(issue.id) && !starting.has(issue.id) },
      events: issue.events.slice(Math.max(0, start)).filter(e => e.kind.startsWith("string.")),
    });
  });

  router.get(endpoint + "/replay/:runId", async (req, res) => {
    const issue = await (await storeFor()).getIssue(String(req.params.id));
    if (!issue || issue.escalation?.runId !== req.params.runId || !req.params.runId.startsWith("replay-")) {
      return void res.sendStatus(404);
    }
    const last = issue.events.findLast(e => e.kind === "string.step" || e.kind === "string.started");
    const frame = recording.steps.find(s => stepText[s.action as keyof typeof stepText] === last?.text) ?? recording.steps[0];
    res.sendFile(frame.screenshot, { root: fixtureDir, cacheControl: false });
  });

  async function start(issue: RepairIssue, replay: boolean, details: ComplaintDetails): Promise<Session> {
    const store = await storeFor();
    const runId = (replay ? "replay-" : "live-") + randomUUID();
    const live = replay ? undefined : portalEnabled() ? await openPortal311(details, runId) : await openLive311(details, runId);
    const session = { runId, liveViewUrl: live?.liveViewUrl ?? replayUrl(issue.id, runId) };

    // Reload before each write so a long-running handoff preserves intervening edits.
    async function record(kind: string, text: string, review = false, params?: Record<string, string | boolean>) {
      const latest = await store.getIssue(issue.id);
      if (!latest || (kind !== "string.started" && latest.escalation?.runId !== runId)) throw Error("Run was replaced.");
      latest.escalation = review ? { runId, stoppedAt: "review" } : { runId };
      if (review) latest.status = "escalated";
      latest.events.push({ at: new Date().toISOString(), actor: "system", kind, text, ...(params ? { params } : {}) });
      await store.putIssue(latest);
      publish(latest);
    }

    try {
      await record("string.started", replay ? "Started the demo replay." : portalEnabled() ? "Started the official NYC311 session." : "Started the live practice session.", false, { replay });
    } catch (error) {
      await live?.close().catch(() => {});
      throw error;
    }
    active.set(issue.id, session);
    // "handoff" also counts as Review: the form is in the tenant's hands. Contact values never reach an event.
    const progress = (step: keyof typeof stepText, params?: Record<string, string>) =>
      record("string.step", stepText[step], step === "review" || step === "handoff", { step, ...params });
    async function finish() {
      try {
        if (live) await live.run(progress);
        else await replay311(progress);
      } catch {
        await record("string.failed", "Session interrupted before Review.");
      } finally {
        active.delete(issue.id);
        await live?.close().catch(() => {});
      }
    }
    void finish().catch(() => { /* The status endpoint detects an interrupted run after a store failure. */ });
    return session;
  }

  router.post(endpoint, async (req, res) => {
    if (req.body?.consent !== true) return void res.status(400).json({ error: "Your consent is required to start." });
    const issue = await (await storeFor()).getIssue(String(req.params.id));
    if (!issue) return void res.status(404).json({ error: "Repair record not found." });
    const details = complaintDetails(req.body.details, issue);
    if (!details) {
      return void res.status(400).json({ error: "Check the complaint address, apartment, problem and contact details." });
    }

    if (issue.status === "confirmed" || issue.status === "not_disputed") {
      return void res.status(409).json({ error: "This repair is already closed." });
    }

    const current = active.get(issue.id);
    if (current) return void res.json(current);
    if (issue.escalation?.stoppedAt === "review") {
      const { runId } = issue.escalation;
      return void res.json({ runId, liveViewUrl: runId.startsWith("replay-")
        ? replayUrl(issue.id, runId) : "/escalate/" + encodeURIComponent(issue.id) });
    }
    let pending = starting.get(issue.id);
    if (!pending) {
      // Real 311 mode shows only the real portal: no practice replay.
      pending = start(issue, isMock("string") || (req.body.replay === true && !portalEnabled()), details);
      starting.set(issue.id, pending);
    }
    try {
      res.json(await pending);
    } catch {
      res.status(503).json({ error: portalEnabled() ? "Could not open the NYC311 session. Try again." : "Could not open the session. Try the demo replay." });
    } finally {
      starting.delete(issue.id);
    }
  });
  return router;
}

export const router = createEscalateRouter();
