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
      precheck: {
        sameSpot: false,
        problemGone: false,
        reused: true,
        fresh: false,
        pass: false,
        reasons: [
          "This does not look like the same spot as the before photo. The after photo shows a bathroom sink, not the kitchen pipe.",
          "The problem still looks visible. The leaking pipe is not in the after photo.",
          "This exact photo was used before. Take a new photo of the repair.",
          "This photo was not taken in the last 10 minutes. Take a new one now with the camera.",
        ],
        details: {
          sameSpot: { en: "The after photo shows a bathroom sink, not the kitchen pipe.", es: "La foto de después muestra un lavabo de baño, no el tubo de la cocina." },
          problemGone: { en: "The leaking pipe is not in the after photo.", es: "El tubo con la fuga no aparece en la foto de después." },
        },
      },
    },
    {
      n: 2,
      startedAt: iso(30),
      afterPhotoUrl: "/demo/after-fixed.svg",
      fixedAt: iso(4),
      precheck: {
        sameSpot: true,
        problemGone: true,
        reused: false,
        fresh: true,
        pass: true,
        reasons: [
          "Same spot as the before photo. Same pipe and wall as the before photo.",
          "The problem looks fixed. The pipe joint is sealed and the floor is dry.",
          "New photo, not used before.",
          "Taken in the last 10 minutes.",
        ],
        details: {
          sameSpot: { en: "Same pipe and wall as the before photo.", es: "El mismo tubo y la misma pared que en la foto de antes." },
          problemGone: { en: "The pipe joint is sealed and the floor is dry.", es: "La unión del tubo está sellada y el piso está seco." },
        },
      },
    },
  ],
  events: [
    { at: iso(160), actor: "tenant", kind: "created", text: "Resident opened a repair record for Apt 4B: leak under the kitchen sink.", params: { unit: "4B" } },
    { at: iso(158), actor: "tenant", kind: "notice.sent", text: "Resident sent the repair letter to the landlord. The repair clock starts now." },
    { at: iso(150), actor: "landlord", kind: "claimed", text: "Landlord claimed the repair. Attempt 1 started.", params: { n: 1 } },
    {
      at: iso(120),
      actor: "pro",
      kind: "attempt.after_photo",
      text: "Pro added an after-photo for attempt 1. It did not pass the photo check: it does not show the same spot as the before photo; this photo was used before.",
      params: { n: 1, pass: false, estimated: false, failed: "sameSpot,notReused" },
    },
    { at: iso(30), actor: "system", kind: "attempt.opened", text: "Attempt 2 started.", params: { n: 2 } },
    {
      at: iso(4),
      actor: "pro",
      kind: "attempt.after_photo",
      text: "Pro added an after-photo for attempt 2. It passed the photo check. Fixed, pending the resident: they have 72 hours to say it is still broken.",
      params: { n: 2, pass: true, estimated: false },
    },
  ],
  stopgaps: [],
  status: "fixed_pending",
};
