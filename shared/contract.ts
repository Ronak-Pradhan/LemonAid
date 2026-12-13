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
  text: string;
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

export type Party = "tenant" | "landlord" | "pro";
export type Role = Party;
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
  reused: boolean;
  fresh: boolean;
  pass: boolean;
  reasons: string[]; // plain language, shown to the pro and the tenant
};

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
  actor: Party | "system";
  kind: string; // e.g. "created", "notice.sent", "claimed", "attempt.after_photo", "string.step"
  text: string; // plain English line for the timeline
};

export type Stopgap = {
  id: string;
  item: "space_heater" | "leak_tray";
  amountCents: number;
  checkoutSessionId: string;
  status: "pending" | "paid";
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
  landlordToken: string; // server only: never sent to clients
  proToken: string; // server only: never sent to clients
  claimedAt?: string;
  attempts: Attempt[];
  events: IssueEvent[];
  stopgaps: Stopgap[];
  status: IssueStatus;
  verifiedResident?: VerifiedResident;
  escalation?: { runId: string; liveViewUrl?: string; stoppedAt?: "review" };
};

/**
 * What every client sees: the issue without the secret tokens, plus the repair
 * clock (T10) computed by the server when the issue was sent.
 */
export type PublicIssue = Omit<RepairIssue, "landlordToken" | "proToken"> & { clock?: ClockState };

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
  proUrl: string;
};

// POST /api/photos  (multipart/form-data: image: File) -> stored photo
export type PhotoResponse = { url: string; key: string };

// WebSocket /ws?issue=<id>: server pushes the latest issue after every change
export type IssueSocketMessage = { type: "issue.updated"; issue: PublicIssue };

// Filled in by their task owners (see the plan): AbatementEstimate (T4),
// ClockState (T10), AddressReport (T12).
export type AbatementEstimate = { lowUsd: number; highUsd: number; days: number; lowPct: number; highPct: number; basis: string; sources: string[]; label: string };

// T10 (repair clock, F2). Computed on the server, never stored. Strings are plain
// English (landlord view, pro page, proof export); the tenant screen localizes
// from hpdClass and status. Deadlines are always "Our target: ...", never the law.
export type ClockState = {
  sinceNoticeHours: number; // 0 until the letter is sent
  attempts: number;
  nextAction: string;
  targetLabel: string; // always starts with "Our target"
  hpdClass: HpdClass;
  ifCitedText: string; // always says "if cited"
};

// ---------------------------------------------------------------------------
// T12: Check an address (S2 data) and licensed pros (S3). Owner of the data: T12.
// ---------------------------------------------------------------------------

// GET /api/address?q=<NYC street address or listing URL>
// Every source runs in parallel with its own timeout; the report always returns
// within 12 s. A source that failed or timed out has ok: false in runLog and its
// field holds the empty value (rent: null, quotes: [], city with no records).
export type AddressReport = {
  building: BuildingInfo;
  /** From LemonAid's own resident-confirmed repairs; demo: true means seeded numbers ("Demo data"). */
  repairSpeed: { medianDays: number; confirmedRepairs: number; demo: boolean };
  /** Only checked when q is a listing URL. reusedPhotoUrls: pages elsewhere showing the listing's photos. null: not checked. */
  scamFlags: { reusedPhotoUrls: string[]; listerMatchesDeedOwner: boolean | null };
  city: BuildingResponse;
  /** Neighborhood asking rent found on public rental pages (String). */
  rent: { medianUsd: number; sampleSize: number; sources: string[] } | null;
  /** What tenants have written online, with the source. Reviews, never facts. */
  quotes: { text: string; sourceUrl: string; site: string }[];
  /** Other buildings near this one with open HPD violations. */
  nearbyViolations: { lat: number; lon: number; open: number }[];
  runLog: { site: string; ms: number; ok: boolean }[];
};

// GET /api/pros?trade=plumber&zip=10036 -> LicensedPro[] (NYC DOB license data, ACTIVE only)
export const PRO_TRADES = ["plumber", "electrician", "general_contractor", "oil_burner", "fire_suppression"] as const;
export type ProTrade = (typeof PRO_TRADES)[number];
export type LicensedPro = { name: string; license: string; status: "ACTIVE"; verifyUrl: string };
