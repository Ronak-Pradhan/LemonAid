// The shared repair record (F1): pure model functions. Storage, locking and
// live updates live in issuesService.ts; HTTP in routes/issues.ts.
import { randomBytes, timingSafeEqual } from "node:crypto";
import type {
  Attempt,
  Category,
  CreateIssueRequest,
  CreateIssueResponse,
  DetectedIssue,
  HpdClass,
  IssueEvent,
  RepairIssue,
  Role,
} from "../../../shared/contract.ts";
import { CATEGORIES, CATEGORY_LABELS } from "../../../shared/contract.ts";

/** A refused action. `status` is the HTTP status; `message` is shown to the user as is. */
export class ActionError extends Error {
  // No parameter properties: the dev API runs on Node's strip-only TypeScript.
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

/** Starting HPD class by category until the repair clock (T10) refines it with severity. */
export function defaultHpdClass(category: Category): HpdClass {
  switch (category) {
    case "heat_hot_water":
    case "lead_paint":
    case "safety_structural":
      return "C";
    case "mold_leak":
    case "pests":
    case "plumbing":
    case "electrical":
      return "B";
    default:
      return "A";
  }
}

/** URL-safe random string. 12 bytes for ids, 24 for link tokens: unguessable either way. */
export function randomId(bytes = 12): string {
  return randomBytes(bytes).toString("base64url");
}

function text(value: unknown): string | undefined {
  return typeof value === "string" && value.trim() ? value.trim() : undefined;
}

/** Checks an untrusted POST /api/issues body. Throws a 400 with a plain message. */
export function parseCreateRequest(body: unknown): CreateIssueRequest {
  const b = (body ?? {}) as Record<string, unknown>;
  const address = text(b.address);
  const unit = text(b.unit);
  const beforePhotoUrl = text(b.beforePhotoUrl);
  if (!address) throw new ActionError(400, "Add the building address.");
  if (!unit) throw new ActionError(400, "Add the apartment number.");
  if (!beforePhotoUrl) throw new ActionError(400, "Add a photo of the problem first.");
  const detected = Array.isArray(b.detected) ? (b.detected as DetectedIssue[]) : [];
  for (const d of detected) {
    if (!d || !CATEGORIES.includes(d.category)) throw new ActionError(400, "One of the detected problems has an unknown type.");
  }
  const rent = Number(b.monthlyRentUsd);
  return {
    address,
    unit,
    beforePhotoUrl,
    detected,
    lang: text(b.lang) ?? "en",
    bbl: text(b.bbl),
    monthlyRentUsd: Number.isFinite(rent) && rent > 0 ? rent : undefined,
  };
}

export function appendEvent(issue: RepairIssue, event: Omit<IssueEvent, "at">, now: Date): RepairIssue {
  return { ...issue, events: [...issue.events, { at: now.toISOString(), ...event }] };
}

/** What the problem is called in English event lines. */
export function problemLabel(issue: Pick<RepairIssue, "detected" | "category" | "lang">): string {
  const first = issue.detected[0];
  const english = first?.label_en ?? (issue.lang.startsWith("en") ? first?.label : undefined);
  return english ?? CATEGORY_LABELS[issue.category].toLowerCase();
}

export function createIssue(req: CreateIssueRequest, now: Date): RepairIssue {
  const category = req.detected[0]?.category ?? "other";
  const issue: RepairIssue = {
    id: randomId(12),
    createdAt: now.toISOString(),
    address: req.address,
    ...(req.bbl ? { bbl: req.bbl } : {}),
    unit: req.unit,
    lang: req.lang,
    ...(req.monthlyRentUsd ? { monthlyRentUsd: req.monthlyRentUsd } : {}),
    category,
    hpdClass: defaultHpdClass(category),
    detected: req.detected,
    beforePhotoUrl: req.beforePhotoUrl,
    landlordToken: randomId(24),
    proToken: randomId(24),
    attempts: [],
    events: [],
    stopgaps: [],
    status: "open",
  };
  return appendEvent(
    issue,
    { actor: "tenant", kind: "created", text: `Resident opened a repair record for Apt ${req.unit}: ${problemLabel(issue)}.` },
    now,
  );
}

export function issueLinks(issue: RepairIssue): Omit<CreateIssueResponse, "issue"> {
  return {
    tenantUrl: `/issue/${issue.id}`,
    landlordUrl: `/l/${issue.id}?t=${issue.landlordToken}`,
    proUrl: `/p/${issue.id}?t=${issue.proToken}`,
  };
}

function sameSecret(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

/** No token = tenant. A token must match the landlord or pro link exactly, or it is refused. */
export function roleFor(issue: RepairIssue, token?: string): Role {
  if (!token) return "tenant";
  if (sameSecret(token, issue.landlordToken)) return "landlord";
  if (sameSecret(token, issue.proToken)) return "pro";
  throw new ActionError(403, "This link is not valid for this repair. Ask for a new link.");
}

export function requireRole(role: Role, allowed: Role[], message: string): void {
  if (!allowed.includes(role)) throw new ActionError(403, message);
}

export function currentAttempt(issue: RepairIssue): Attempt | undefined {
  return issue.attempts.at(-1);
}

/** Replaces the current (last) attempt. */
export function withCurrentAttempt(issue: RepairIssue, patch: Partial<Attempt>): RepairIssue {
  const last = currentAttempt(issue);
  if (!last) return issue;
  return { ...issue, attempts: [...issue.attempts.slice(0, -1), { ...last, ...patch }] };
}

export const CLOSED_STATUSES: RepairIssue["status"][] = ["confirmed", "not_disputed"];

/** Tenant sent the letter. Records the notice time once; repeats return null (no change). */
export function recordNotice(issue: RepairIssue, role: Role, now: Date): RepairIssue | null {
  requireRole(role, ["tenant"], "Only the resident can record that the letter was sent.");
  if (issue.noticeSentAt) return null;
  return appendEvent(
    { ...issue, noticeSentAt: now.toISOString() },
    { actor: "tenant", kind: "notice.sent", text: "Resident sent the repair letter to the landlord. The repair clock starts now." },
    now,
  );
}

/** Landlord claims the repair from their link. Starts attempt 1. Repeats return null. */
export function claimIssue(issue: RepairIssue, role: Role, now: Date): RepairIssue | null {
  requireRole(role, ["landlord"], "Only the landlord's link can claim this repair.");
  if (issue.claimedAt) return null;
  if (CLOSED_STATUSES.includes(issue.status)) throw new ActionError(409, "This repair is already closed.");
  const attempts: Attempt[] = issue.attempts.length ? issue.attempts : [{ n: 1, startedAt: now.toISOString() }];
  return appendEvent(
    { ...issue, claimedAt: now.toISOString(), attempts, status: issue.status === "open" ? "claimed" : issue.status },
    { actor: "landlord", kind: "claimed", text: `Landlord claimed the repair. Attempt ${attempts.length} started.` },
    now,
  );
}
