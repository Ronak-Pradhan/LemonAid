import type { AnalyzeResponse, LetterResponse, PublicIssue, RightsResponse } from "@shared/contract";

/*
  Client-side stand-ins used ONLY when a server route answers 404 (not merged yet),
  so the screens can be built and reviewed before T1 and T2 land. Every screen that
  uses them shows the "Demo data" badge. Remove once T1 and T2 are on main.
*/
export const DEMO_ANALYZE: AnalyzeResponse = {
  summary: "Water is leaking under the kitchen sink and has damaged the cabinet floor.",
  issues: [
    {
      category: "mold_leak",
      label: "Leak under the kitchen sink",
      severity: "high",
      evidence: "Standing water and a swollen, stained cabinet floor under the drain pipe.",
      confidence: 0.92,
      label_en: "Leak under the kitchen sink",
      evidence_en: "Standing water and a swollen, stained cabinet floor under the drain pipe.",
    },
  ],
};

export const DEMO_RIGHTS: RightsResponse = {
  rights: [
    {
      category: "mold_leak",
      rule: "Your landlord must fix leaks and the conditions that cause mold.",
      what_to_do: "Tell your landlord in writing and keep a copy. If it is not fixed, call 311.",
      source_url: "https://www.nyc.gov/site/hpd/services-and-information/mold.page",
    },
  ],
};

export const DEMO_LETTER = (address: string, unit: string): LetterResponse => ({
  letter_en: `Dear property owner,\n\nI am the tenant at ${address}, Apartment ${unit}. I am writing to tell you that water is leaking under the kitchen sink and has damaged the cabinet floor.\n\nPlease repair it as soon as possible. I am keeping a record of this request.\n\nThank you.`,
  letter_translated: `Estimado propietario:\n\nSoy el inquilino de ${address}, apartamento ${unit}. Le escribo para informarle que hay una filtración de agua debajo del fregadero de la cocina que ha dañado el piso del gabinete.\n\nPor favor, repárelo lo antes posible. Estoy guardando un registro de esta solicitud.\n\nGracias.`,
});

const now = Date.now();
const iso = (hoursAgo: number) => new Date(now - hoursAgo * 3600_000).toISOString();

/** /issue/demo before T2 lands: an issue mid-way through attempt 2. */
export const DEMO_ISSUE: PublicIssue = {
  id: "demo",
  createdAt: iso(160),
  address: "260 Ocean Parkway, Brooklyn",
  unit: "4B",
  lang: "es",
  monthlyRentUsd: 2400,
  category: "mold_leak",
  hpdClass: "B",
  detected: DEMO_ANALYZE.issues,
  beforePhotoUrl: "/demo/before.svg",
  noticeSentAt: iso(158),
  claimedAt: iso(150),
  attempts: [
    {
      n: 1,
      startedAt: iso(150),
      afterPhotoUrl: "/demo/after-reused.svg",
      precheck: { sameSpot: false, problemGone: false, reused: true, fresh: false, pass: false, reasons: ["Not the same spot as the first photo", "This photo was found in another repair record"] },
    },
    { n: 2, startedAt: iso(30), afterPhotoUrl: "/demo/after-fixed.svg", fixedAt: iso(4), precheck: { sameSpot: true, problemGone: true, reused: false, fresh: true, pass: true, reasons: [] } },
  ],
  events: [
    { at: iso(160), actor: "tenant", kind: "created", text: "Tenant reported a leak under the kitchen sink." },
    { at: iso(158), actor: "tenant", kind: "notice.sent", text: "Letter sent to the landlord. The clock started." },
    { at: iso(150), actor: "landlord", kind: "claimed", text: "Landlord claimed the repair." },
    { at: iso(120), actor: "pro", kind: "attempt.after_photo", text: "After-photo rejected: not the same spot, photo reused." },
    { at: iso(30), actor: "system", kind: "attempt.opened", text: "Attempt 2 opened." },
    { at: iso(4), actor: "pro", kind: "attempt.after_photo", text: "After-photo passed the check. Waiting for the resident." },
  ],
  stopgaps: [],
  status: "fixed_pending",
};
