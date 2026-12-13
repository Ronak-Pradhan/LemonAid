// Shared API contract. Source of truth for every route and screen.
// Owner: Ronak. Propose changes in a PR titled "SHARED: ..." (see AGENTS.md).
// Part 1 is LemonAid 1 (unchanged). Part 2 is LemonAid 2.

export const CATEGORIES = [
  "heat_hot_water",
  "mold_leak",
  "pests",
  "plumbing",
  "electrical",
  "lead_paint",
  "safety_structural",
  "other",
] as const;

export type Category = (typeof CATEGORIES)[number];

export const CATEGORY_LABELS: Record<Category, string> = {
  heat_hot_water: "Heat & hot water",
  mold_leak: "Mold & leaks",
  pests: "Pests",
  plumbing: "Plumbing",
  electrical: "Electrical",
  lead_paint: "Lead paint",
  safety_structural: "Safety & structure",
  other: "Other",
};

export type Severity = "low" | "medium" | "high";

// POST /api/analyze-photo  (multipart/form-data: image: File, lang: string)
export type DetectedIssue = {
  category: Category;
  label: string; // short, in the requested language
  severity: Severity;
  evidence: string; // what in the photo supports this
  confidence: number; // 0..1
  label_en?: string; // English versions, used in the letter to the landlord
  evidence_en?: string;
};

export type AnalyzeResponse = {
  issues: DetectedIssue[];
  summary: string; // in the requested language
  estimated?: boolean; // true when the AI call failed or timed out and this is the fixture
};

// GET /api/building?address=...
export type BuildingInfo = {
  bbl: string;
  bin?: string;
  address: string;
  borough: string;
  lat: number;
  lon: number;
};

export type CategoryHistory = {
  category: Category;
  city: { complaints_2y: number; open_violations: number; last_date?: string };
  tenant_reports: { count: number; last_date?: string };
};

export type TimelineEvent = {
  date: string; // ISO date
  source: "311" | "hpd" | "tenant";
  category: Category;
  text: string; // English fallback; the client localizes from the fields below when present
  // Polish (address group): HPD violation class and status, so the client can say it in the reader's language.
  violationClass?: string;
  status?: "open" | "closed";
};

export type BuildingResponse = {
  building: BuildingInfo;
  categories: CategoryHistory[];
  timeline: TimelineEvent[];
};

// POST /api/rights  body: RightsRequest
export type RightsRequest = { categories: Category[]; lang: string };

export type Right = {
  category: Category;
  rule: string; // plain language, in the requested language
  what_to_do: string;
  source_url: string; // official nyc.gov / ny.gov page
};

export type RightsResponse = { rights: Right[] };

// POST /api/letter  body: LetterRequest
export type LetterRequest = {
  address: string;
  issues: DetectedIssue[];
  lang: string;
  tenant_name?: string;
  unit?: string;
};

export type LetterResponse = {
  letter_en: string; // always English, this is what goes to the landlord
  letter_translated?: string; // tenant's language, for their understanding
};

// POST /api/reports  body: ReportRequest
export type ReportRequest = { bbl: string; categories: Category[]; note?: string };
export type ReportResponse = { id: string };

// GET /api/reports?bbl=...
export type TenantReport = ReportRequest & { id: string; created_at: string };
export type ReportsResponse = { reports: TenantReport[] };

// Error shape for every route
export type ApiError = { error: string };

// ---------------------------------------------------------------------------
// Part 2: LemonAid 2 (repair record, proof, clock, integrations)
// ---------------------------------------------------------------------------

// The record is only between the resident and the landlord (Dec 13: the pro role and
// its /p/ link were removed; the landlord sends the after-photo).
export type Party = "tenant" | "landlord";
export type Role = Party;
/** Records from before Dec 13 may still carry events by the landlord's pro. Screens show them as such. */
export type LegacyActor = "pro";
export type HpdClass = "A" | "B" | "C";

export type IssueStatus =
  | "open" // tenant created it, landlord not yet in
  | "claimed" // landlord opened the link and claimed it
  | "fixed_pending" // after-photo passed the pre-check; tenant has 72h to dispute
  | "confirmed" // tenant confirmed the fix
  | "not_disputed" // 72h (and a cold night for heat) passed with no dispute
  | "escalated"; // tenant chose 311 (String stops on Review)

export type PrecheckResult = {
  sameSpot: boolean;
  problemGone: boolean;
  pass: boolean; // sameSpot && problemGone
  reasons: string[]; // plain English, failed checks first; old clients and the proof package show these
  /** Polish (tenant group): the model's own sentence per check, by language code ("en" always, plus the resident's language). Missing on old records. */
  details?: { sameSpot?: PrecheckDetail; problemGone?: PrecheckDetail };
  /**
   * Legacy (records before Dec 13): the photo reuse and freshness checks, now
   * removed. Old records may carry them; screens show them only when they failed.
   */
  reused?: boolean;
  fresh?: boolean;
};
export type PrecheckDetail = { en: string } & Partial<Record<string, string>>;

export type Attempt = {
  n: number; // 1, 2, 3...
  startedAt: string; // ISO
  afterPhotoUrl?: string;
  precheck?: PrecheckResult;
  fixedAt?: string; // when the pre-check passed
  outcome?: "still_leaking" | "confirmed" | "not_disputed";
};

export type IssueEvent = {
  at: string; // ISO
  actor: Party | "system" | LegacyActor;
  kind: string; // e.g. "created", "notice.sent", "claimed", "attempt.after_photo", "string.step"
  text: string; // plain English line for the timeline (fallback when a client cannot localize)
  /** Polish (tenant group): values clients need to localize `kind` (attempt n, pass, failed checks, item, step). */
  params?: Record<string, string | number | boolean>;
};

export type Stopgap = {
  id: string;
  item: "space_heater" | "leak_tray";
  amountCents: number;
  checkoutSessionId: string;
  status: "pending" | "paid";
  /** Payment step simulated: Bilt's staging checkout does not complete test payments. */
  simulated?: boolean;
};

export type VerifiedResident = { leaseId: string; unit: string; source: "bilt_prototype" };

export type RepairIssue = {
  id: string;
  createdAt: string;
  address: string;
  bbl?: string;
  unit: string;
  lang: string;
  monthlyRentUsd?: number;
  category: Category;
  hpdClass: HpdClass;
  detected: DetectedIssue[];
  beforePhotoUrl: string;
  noticeSentAt?: string;
  landlordToken: string; // server only: never sent to clients. (Old records may also hold a dead proToken; toPublic strips it.)
  claimedAt?: string;
  attempts: Attempt[];
  events: IssueEvent[];
  stopgaps: Stopgap[];
  status: IssueStatus;
  verifiedResident?: VerifiedResident;
  escalation?: { runId: string; liveViewUrl?: string; stoppedAt?: "review" };
  /**
   * Demo reliability: true once POST /api/demo/backdate/:id moved this record's
   * times into the past (seeded demo story). Screens show the "Demo data" badge.
   */
  demo?: boolean;
  /** Bilt P4 (pay on proof, prototype): the landlord's payment to their pro, held at booking. Never gates the status. */
  payOnProof?: PayOnProof;
  /**
   * Bilt P6: an AI agent filed this record through MCP, which never hands out the
   * landlord link. The tenant page hands it to the resident once instead
   * (POST /api/issues/:id/landlord-link), like the web flow does at creation.
   */
  landlordLinkPending?: boolean;
};

/**
 * What every client sees: the issue without the secret tokens, plus the repair
 * clock (T10) computed by the server when the issue was sent.
 */
export type PublicIssue = Omit<RepairIssue, "landlordToken"> & { clock?: ClockState };

// GET /api/issues/:id?t=<token>  (no token = tenant view)
export type IssueResponse = { issue: PublicIssue; role: Role };

// POST /api/issues  body: CreateIssueRequest
export type CreateIssueRequest = {
  address: string;
  bbl?: string;
  unit: string;
  lang: string;
  monthlyRentUsd?: number;
  detected: DetectedIssue[];
  beforePhotoUrl: string; // from POST /api/photos
};
export type CreateIssueResponse = {
  issue: PublicIssue;
  tenantUrl: string;
  landlordUrl: string;
};

// POST /api/photos  (multipart/form-data: image: File) -> stored photo
export type PhotoResponse = { url: string; key: string };

// WebSocket /ws?issue=<id>: server pushes the latest issue after every change
export type IssueSocketMessage = { type: "issue.updated"; issue: PublicIssue };

// Filled in by their task owners (see the plan): AbatementEstimate (T4),
// ClockState (T10), AddressReport (T12).
export type AbatementEstimate = { lowUsd: number; highUsd: number; days: number; lowPct: number; highPct: number; basis: string; sources: string[]; label: string };

// T10 (repair clock, F2). Computed on the server, never stored. Strings are plain
// English (landlord view, proof export); the tenant screen localizes
// from hpdClass and status. Deadlines are always "Our target: ...", never the law.
export type ClockState = {
  sinceNoticeHours: number; // 0 until the letter is sent
  attempts: number;
  nextAction: string;
  targetLabel: string; // always starts with "Our target"
  hpdClass: HpdClass;
  ifCitedText: string; // always says "if cited"
};

// T13 (landlord view). Landlord-token routes in netlify/server/routes/landlord.ts.
// The landlord sends the after-photo: POST /api/issues/:id/after-photo?t=<landlordToken> (multipart image).
// POST /api/issues/:id/book-pro?t=<landlordToken> -> IssueResponse. Logs that the landlord booked a pro
// (Bilt prototype); the pro gets no link or account. Never changes status.
export type BookProRequest = { pro?: { name: string; license?: string }; payOnProof?: { amountUsd: number } };
export const BOOK_PRO_EVENT = "pro.booked";

// T14 (send a stopgap via Bilt Checkout, P2). Landlord-token routes in netlify/server/routes/stopgap.ts.
// A stopgap never changes the repair status; "paid" only comes from the server polling Bilt.
export type StopgapItem = Stopgap["item"];
/** Our own Bilt Checkout line-item prices (staging does not move money). */
export const STOPGAP_PRICE_CENTS: Record<StopgapItem, number> = { space_heater: 4999, leak_tray: 2499 };
// POST /api/issues/:id/stopgap?t=<landlordToken>  body: StopgapStartRequest -> StopgapStartResponse
export type StopgapStartRequest = { item: StopgapItem };
export type StopgapStartResponse = IssueResponse & {
  stopgap: Stopgap;
  /** The Bilt hosted checkout page. Its launch code lasts about 5 min; never stored on the record. */
  hostedUrl: string;
  /** "staging" = a real Bilt Checkout staging session; "mock" = fixture (no BILT_CLIENT_SECRET or MOCK_BILT=1). */
  mode: "staging" | "mock";
  /** When the Bilt session expires (30 min). */
  expiresAt: string;
};
// GET /api/stopgap/mode -> whether checkout is the real Bilt staging or the mock, for honest labels
export type StopgapModeResponse = { mode: StopgapStartResponse["mode"] };
// GET /api/issues/:id/stopgap/:stopgapId?t=<landlordToken> -> IssueResponse (asks Bilt once, records "paid" once)
export const STOPGAP_SENT_EVENT = "stopgap.sent";
export const STOPGAP_PAID_EVENT = "stopgap.paid";
/** Mock-mode checkout session ids start with this, so screens can label them honestly. */
export const MOCK_STOPGAP_SESSION_PREFIX = "mock_";

// T17 (proof package, F3 export). GET /api/issues/:id/proof[?t=<landlord token>]
// One record, free, readable by anyone holding a valid link for the issue. Never
// carries link tokens. Every time is New York time, already formatted with "ET",
// so the screen, print and any later bulk export (Whop, T16) show the same text.
export type ProofTime = { iso: string; et: string };
export type ProofTone = "ok" | "neutral" | "wait" | "alert";
/** "Confirmed by the resident" and "Not disputed within 72 hours" are always distinct labels. */
export type ProofOutcome = { label: string; how: string; at?: ProofTime; tone: ProofTone };
export type ProofAttempt = {
  n: number;
  startedAt: ProofTime;
  afterPhotoUrl?: string;
  photoBy?: string; // "Landlord" (old records: "Landlord's pro")
  photoAt?: ProofTime; // when the after-photo shown was added
  precheck?: { pass: boolean; estimated: boolean; checks: { label: string; ok: boolean }[]; reasons: string[] };
  rejected: { at: ProofTime; text: string }[]; // earlier after-photos in this attempt that did not pass
  fixedAt?: ProofTime;
  outcome?: ProofOutcome;
};
export type ProofPackage = {
  id: string;
  title: string; // "LemonAid repair proof"
  address: string;
  unit: string;
  category: Category;
  categoryLabel: string;
  hpdClass: HpdClass;
  hpdClassLabel: string; // "Class B if cited"
  ifCitedText: string;
  problems: { label: string; severity: Severity; evidence?: string }[];
  beforePhotoUrl: string;
  reportedAt: ProofTime;
  noticeSentAt?: ProofTime;
  claimedAt?: ProofTime;
  noticeToFix?: string; // "1 day 6 hours"
  status: IssueStatus;
  result: ProofOutcome; // where the record stands now
  verifiedResident?: string; // T15 line, when the confirm step matched a lease
  attempts: ProofAttempt[];
  stopgaps: { item: string; amount: string; status: Stopgap["status"]; via: string; sentAt?: ProofTime; paidAt?: ProofTime }[];
  /** Bilt P4: one line about the held payment (no amount; the price is between landlord and pro). */
  payOnProof?: string;
  timeline: { at: ProofTime; actor: string; text: string }[];
  generatedAt: ProofTime;
  footer: string;
};

// Bilt P4 (pay on proof, prototype of Bilt Checkout's planned authorize-and-capture).
// The landlord's payment to their pro is held at booking and released when the resident
// confirms or 72 hours pass undisputed. A dispute keeps it held for the next attempt;
// cancelling the booking voids it. Repair status never depends on payment (decision 8).
// No money moves. Landlord-token routes in netlify/server/routes/landlord.ts.
export type PayOnProofState = "held" | "released" | "voided";
export type PayOnProof = {
  /** The pro's quote. Stripped from the resident's view (the price is between the landlord and their pro). */
  amountUsd?: number;
  state: PayOnProofState;
  heldAt: string;
  releasedAt?: string;
  voidedAt?: string;
  pro?: string; // the booked pro's name, text only (no pro account)
};
/** Largest quote the prototype accepts. */
export const PAY_ON_PROOF_MAX_USD = 25_000;
export const PAY_HELD_EVENT = "pay.held";
export const PAY_KEPT_EVENT = "pay.kept";
export const PAY_RELEASED_EVENT = "pay.released";
export const PAY_VOIDED_EVENT = "pay.voided";
// POST /api/issues/:id/cancel-booking?t=<landlordToken> -> IssueResponse. Voids a held payment.
export const BOOKING_CANCELLED_EVENT = "pro.booking_cancelled";

// Bilt P6 (repair tools for AI agents). Remote MCP server at /mcp (Streamable HTTP,
// netlify/server/routes/mcp.ts). Events written through it carry params.via = "mcp",
// so every screen can say "Filed by an AI agent (MCP)".
export const VIA_MCP = "mcp";
// POST /api/issues/:id/landlord-link (resident, once, only while landlordLinkPending) -> LandlordLinkResponse
export type LandlordLinkResponse = { landlordUrl: string };
// POST /api/issues/:id/before-photo (multipart image; resident only) -> IssueResponse.
// For records filed without a photo (an agent filed it from text): the resident adds it later.
