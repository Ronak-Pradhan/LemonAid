// Bilt P6: LemonAid's repair tools for AI agents, as an MCP server. Bilt launched a
// Member MCP for this hackathon; this is what a maintenance tool on it would look
// like, running for real on LemonAid's repair record.
//
// Auth: the issue id is the resident's capability, exactly like the tenant link
// (/issue/<id>). Every tool acts as the resident. The landlord link token never
// leaves through here: tool results are built from the resident's public view.
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { z } from "zod";
import type { CreateIssueRequest, DetectedIssue, PublicIssue } from "../../../../shared/contract.ts";
import { CATEGORIES } from "../../../../shared/contract.ts";
import { analyzePhoto } from "../ai/index.ts";
import { DISPUTE_WINDOW_HOURS } from "../attempts.ts";
import { ActionError } from "../issues.ts";
import type { IssueService } from "../issuesService.ts";
import { buildProofPackage, formatEt } from "../proof.ts";
import type { Store } from "../store.ts";
import { classifyText } from "./classify.ts";
import { fetchPhoto, type FetchedPhoto } from "./fetchPhoto.ts";

export const MCP_LANGS = ["en", "es", "zh", "hi", "bn"] as const;

export type McpDeps = {
  service: IssueService;
  getStore: () => Promise<Store>;
  /** Public origin for links, e.g. https://lemonaid-nyc.netlify.app */
  origin: string;
  analyze?: typeof analyzePhoto;
  classify?: typeof classifyText;
  fetchPhoto?: (url: string) => Promise<FetchedPhoto>;
  now?: () => Date;
};

const VIA = { via: "mcp" } as const;

const STATUS_LABEL: Record<PublicIssue["status"], string> = {
  open: "Open: waiting for the landlord to claim it",
  claimed: "Claimed: the landlord is working on it",
  fixed_pending: "Fixed, pending the resident: the after-photo passed the photo check",
  confirmed: "Confirmed by the resident",
  not_disputed: "Closed as not disputed (the resident did not confirm it)",
  escalated: "The resident prepared a 311 complaint",
};

function ok(data: Record<string, unknown>): CallToolResult {
  return { content: [{ type: "text", text: JSON.stringify(data, null, 2) }], structuredContent: data };
}

function fail(message: string): CallToolResult {
  return { content: [{ type: "text", text: message }], isError: true };
}

/** Refused actions become tool errors with the plain message; anything else is logged and stays generic. */
async function run(fn: () => Promise<CallToolResult>): Promise<CallToolResult> {
  try {
    return await fn();
  } catch (err) {
    if (err instanceof ActionError) return fail(err.message);
    console.error("[mcp] tool failed:", err);
    return fail("Something went wrong on LemonAid's side. Try again in a moment.");
  }
}

/** A photo LemonAid already stores (/api/photos/<key>, relative or on this origin). */
function ownPhotoKey(url: string, origin: string): string | null {
  try {
    const u = new URL(url, origin);
    if (u.origin !== new URL(origin).origin) return null;
    const m = /^\/api\/photos\/([^/?#]+)$/.exec(u.pathname);
    return m ? decodeURIComponent(m[1]) : null;
  } catch {
    return null;
  }
}

/** What the resident can do next, in one plain sentence for the agent to relay. */
export function nextStep(issue: PublicIssue, now: Date): string {
  const last = issue.attempts.at(-1);
  const photoFirst = issue.beforePhotoUrl
    ? ""
    : " Also ask the resident to add a photo of the problem on the tenant page: the repair's after-photo is checked against it.";
  const linkFirst = issue.landlordLinkPending
    ? " The tenant page shows the landlord's link once: the resident opens it and sends that link to the landlord."
    : "";
  switch (issue.status) {
    case "open":
      return issue.noticeSentAt
        ? `Notice sent. Waiting for the landlord to claim the repair.${linkFirst}${photoFirst}`
        : `Send the repair notice with send_repair_notice (it starts the repair clock).${linkFirst}${photoFirst}`;
    case "claimed": {
      const pc = last?.precheck;
      if (pc && !pc.pass) {
        return `The landlord's after-photo for attempt ${last?.n} did not pass the photo check (${pc.reasons[0] ?? "see latest_precheck"}). Waiting for a new after-photo. Nothing for the resident to do yet.${photoFirst}`;
      }
      return `The landlord claimed the repair; attempt ${last?.n ?? 1} is open. Waiting for the fix and its after-photo. Nothing for the resident to do yet.${photoFirst}`;
    }
    case "fixed_pending": {
      const by = last?.fixedAt ? formatEt(new Date(Date.parse(last.fixedAt) + DISPUTE_WINDOW_HOURS * 3600_000).toISOString()) : "";
      const left = last?.fixedAt ? Math.max(0, DISPUTE_WINDOW_HOURS - (now.getTime() - Date.parse(last.fixedAt)) / 3600_000) : 0;
      return `The after-photo passed the photo check. Ask the resident to check the repair in person, then call confirm_fix (still_broken: false if it is fixed, true if it is still broken). They have until ${by} (about ${Math.round(left)} hours) to say it is still broken; after that it closes as not disputed.`;
    }
    case "confirmed":
    case "not_disputed":
      return "This repair is closed. get_proof_package returns the dated record (photos, checks, timeline).";
    case "escalated":
      return "The resident prepared a 311 complaint. Only the resident decides whether to file it, on the tenant page.";
  }
}

function residentCan(issue: PublicIssue): string[] {
  const can = ["get_repair_status", "get_proof_package"];
  if (!issue.noticeSentAt) can.unshift("send_repair_notice");
  if (issue.status === "fixed_pending") can.unshift("confirm_fix");
  return can;
}

/** The status block every tool returns. Built from the resident's view: no tokens, no quote amount. */
export function statusOf(issue: PublicIssue, origin: string, now: Date) {
  const last = issue.attempts.at(-1);
  const pc = last?.precheck;
  const lastFiled = issue.events.findLast((e) => e.kind === "created");
  return {
    issueId: issue.id,
    tenantUrl: `${origin}/issue/${issue.id}`,
    status: issue.status,
    status_label: STATUS_LABEL[issue.status],
    problem: issue.detected[0]?.label_en ?? issue.detected[0]?.label ?? issue.category,
    category: issue.category,
    clock: issue.clock
      ? {
          notice_sent_at: issue.noticeSentAt ? formatEt(issue.noticeSentAt) : null,
          hours_since_notice: issue.clock.sinceNoticeHours,
          target: issue.clock.targetLabel,
          hpd_class: issue.clock.hpdClass,
          if_cited: issue.clock.ifCitedText,
          next_action: issue.clock.nextAction,
        }
      : null,
    attempts: issue.attempts.map((a) => ({
      n: a.n,
      started_at: formatEt(a.startedAt),
      ...(a.fixedAt ? { fixed_at: formatEt(a.fixedAt) } : {}),
      ...(a.outcome ? { outcome: a.outcome } : {}),
    })),
    latest_precheck: pc ? { attempt: last?.n, pass: pc.pass, reasons: pc.reasons } : null,
    has_photo_of_problem: Boolean(issue.beforePhotoUrl),
    ...(issue.payOnProof ? { pay_on_proof: `landlord payment ${issue.payOnProof.state} by Bilt (prototype; repair status never depends on it)` } : {}),
    ...(lastFiled?.params?.via === "mcp" ? { filed_by: "an AI agent (MCP)" } : {}),
    resident_can: residentCan(issue),
    next_step: nextStep(issue, now),
  };
}

const issueId = z
  .string()
  .min(6)
  .max(64)
  .regex(/^[A-Za-z0-9_-]+$/, "issueId is the id from file_repair (letters, digits, - and _)")
  .describe("The repair's id, as returned by file_repair (also the last part of the tenant link /issue/<id>).");

export function createMcpServer(deps: McpDeps): McpServer {
  const now = deps.now ?? (() => new Date());
  const analyze = deps.analyze ?? analyzePhoto;
  const classify = deps.classify ?? classifyText;
  const download = deps.fetchPhoto ?? ((url: string) => fetchPhoto(url));
  const origin = deps.origin.replace(/\/$/, "");

  const server = new McpServer(
    { name: "lemonaid", title: "LemonAid repair record", version: "1.0.0" },
    {
      instructions:
        "LemonAid keeps a shared, dated repair record for New York City renters: the resident and the landlord see the same record, " +
        "the clock starts when the resident sends the notice, and a repair only counts as fixed after the landlord's after-photo passes a photo check (same spot, problem gone) and the resident confirms it (or 72 hours pass undisputed). " +
        "Every tool acts for the resident. Ask the resident before filing, sending the notice or answering confirm_fix. Share the tenantUrl with them: it opens the live record.",
    },
  );

  server.registerTool(
    "file_repair",
    {
      title: "File a repair",
      description:
        "Opens a LemonAid repair record for a problem in the resident's NYC apartment (leak, no heat, mold, pests, broken lock...). " +
        "Use it when the resident wants their landlord to fix something. Ask for the building address, apartment and what is wrong first. " +
        "With photo_url (a public https link to a photo of the problem), LemonAid's vision model reads the photo; otherwise the problem text is classified. " +
        "Returns the issueId (keep it for the other tools), the tenantUrl to give the resident, the status and the next step. Does not contact the landlord: call send_repair_notice next.",
      inputSchema: {
        address: z.string().trim().min(5).max(200).describe("Building street address with borough or ZIP, e.g. '123 Demo St, Brooklyn, NY 11201'."),
        unit: z.string().trim().min(1).max(20).describe("Apartment number, e.g. '4B'."),
        problem: z.string().trim().min(3).max(1000).describe("What is wrong, in the resident's words (any language)."),
        category: z.enum(CATEGORIES).optional().describe("Only if the resident said exactly what kind of problem it is; otherwise LemonAid classifies it."),
        lang: z.enum(MCP_LANGS).optional().describe("The resident's language for their screens: en, es, zh, hi or bn. Default en."),
        photo_url: z.string().url().max(2000).optional().describe("Public https link to a photo of the problem (JPEG, PNG or WebP, 8 MB max)."),
      },
      annotations: { title: "File a repair", readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
    },
    (args) =>
      run(async () => {
        const lang = args.lang ?? "en";
        const store = await deps.getStore();
        let beforePhotoUrl = "";
        let detected: DetectedIssue[] = [];
        let estimated = false;
        let source: "photo" | "text" = "text";
        if (args.photo_url) {
          const own = ownPhotoKey(args.photo_url, origin);
          const stored = own ? await store.getPhoto(own) : null;
          if (own && !stored) throw new ActionError(400, "That LemonAid photo link was not found.");
          const photo = stored ?? (await download(args.photo_url));
          beforePhotoUrl = stored ? `/api/photos/${encodeURIComponent(own!)}` : (await store.putPhoto(photo.bytes, photo.contentType)).url;
          const analysis = await analyze({ mime: photo.contentType, bytes: photo.bytes }, lang, { backend: store.backend });
          if (analysis.issues.length && !analysis.estimated) {
            detected = args.category
              ? [...analysis.issues.filter((i) => i.category === args.category), ...analysis.issues.filter((i) => i.category !== args.category)]
              : analysis.issues;
            source = "photo";
          }
        }
        if (!detected.length) {
          const c = await classify(args.problem, lang, args.category);
          detected = c.detected;
          estimated = c.estimated;
        }
        if (args.category && detected[0]?.category !== args.category) detected = [{ ...detected[0], category: args.category }, ...detected.slice(1)];

        const req: CreateIssueRequest = { address: args.address, unit: args.unit, lang, detected, beforePhotoUrl };
        const created = await deps.service.createRecord(req, VIA);
        const status = statusOf(created.issue, origin, now());
        return ok({
          ...status,
          classified_from: source,
          ...(estimated ? { classification: "estimated (keyword match; the AI was unavailable)" } : {}),
          next_step:
            "Ask the resident if LemonAid should send the repair notice now; then call send_repair_notice. " +
            "Give the resident the tenantUrl: it opens the live record and shows the landlord's link once, to send to the landlord." +
            (beforePhotoUrl ? "" : " The resident should also add a photo of the problem there."),
        });
      }),
  );

  server.registerTool(
    "send_repair_notice",
    {
      title: "Send the repair notice",
      description:
        "Records that the resident sent the repair notice to the landlord, which starts the repair clock (LemonAid's target for this kind of problem, not a legal deadline). " +
        "Ask the resident first. Safe to repeat: the first notice time is kept. Returns the clock state and the next step.",
      inputSchema: { issueId },
      annotations: { title: "Send the repair notice", readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    },
    (args) =>
      run(async () => {
        const { issue } = await deps.service.notice(args.issueId, undefined, VIA);
        return ok(statusOf(issue, origin, now()));
      }),
  );

  server.registerTool(
    "get_repair_status",
    {
      title: "Get repair status",
      description:
        "Reads the live repair record: status, the repair clock, every attempt, the latest after-photo check (pass or fail and why), and what the resident can do next. " +
        "Use it whenever the resident asks how their repair is going. Read-only.",
      inputSchema: { issueId },
      annotations: { title: "Get repair status", readOnlyHint: true, openWorldHint: false },
    },
    (args) =>
      run(async () => {
        const { issue } = await deps.service.get(args.issueId);
        return ok(statusOf(issue, origin, now()));
      }),
  );

  server.registerTool(
    "confirm_fix",
    {
      title: "Confirm or dispute the fix",
      description:
        "The resident's answer after the landlord's after-photo passed the photo check (status fixed_pending). " +
        "still_broken: false confirms the repair and closes it. still_broken: true says it is still broken and opens the next attempt for the landlord. " +
        "Only call it after the resident has checked the repair in person and told you the answer; never guess. Refused in any other status.",
      inputSchema: {
        issueId,
        still_broken: z.boolean().describe("true if the resident says the problem is still there; false if they confirm it is fixed."),
      },
      annotations: { title: "Confirm or dispute the fix", readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
    },
    (args) =>
      run(async () => {
        const { issue } = args.still_broken
          ? await deps.service.stillLeaking(args.issueId, undefined, VIA)
          : await deps.service.confirm(args.issueId, undefined, VIA);
        return ok(statusOf(issue, origin, now()));
      }),
  );

  server.registerTool(
    "get_proof_package",
    {
      title: "Get the proof package",
      description:
        "The repair's dated proof record as JSON (HPD-ready): the reported problem, the notice time, every attempt with its after-photo check, the result (confirmed vs. not disputed are kept distinct) and the full timeline in New York time. " +
        "Use it when the resident needs evidence for HPD, a court or their landlord. Read-only; never contains link keys.",
      inputSchema: { issueId },
      annotations: { title: "Get the proof package", readOnlyHint: true, openWorldHint: false },
    },
    (args) =>
      run(async () => {
        const { issue } = await deps.service.get(args.issueId);
        const proof = buildProofPackage(issue, now());
        const abs = (u: string) => (u.startsWith("/") ? `${origin}${u}` : u);
        return ok({
          ...proof,
          beforePhotoUrl: proof.beforePhotoUrl ? abs(proof.beforePhotoUrl) : "",
          attempts: proof.attempts.map((a) => ({ ...a, ...(a.afterPhotoUrl ? { afterPhotoUrl: abs(a.afterPhotoUrl) } : {}) })),
          printable_url: `${origin}/issue/${issue.id}/proof`,
        });
      }),
  );

  return server;
}
