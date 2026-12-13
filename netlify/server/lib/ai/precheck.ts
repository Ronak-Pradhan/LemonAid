// AI pre-check for proof of repair (F3): a vision model compares the landlord's
// after-photo with the resident's before photo and answers two questions, judged
// against the problem the resident reported (the issue's detected list): same
// spot, and is that problem gone (not "is anything off"). If the model is off or
// fails, the verdict comes from a fixture and the reasons say "AI check
// unavailable, estimated". (Dec 13: the photo freshness and reuse checks were
// removed, so a photo taken earlier, for example a prepared demo photo, is judged
// on what it shows.)
import type { Category, DetectedIssue, PrecheckDetail, PrecheckResult } from "../../../../shared/contract.ts";
import { CATEGORY_LABELS } from "../../../../shared/contract.ts";
import { fixture } from "../mock.ts";
import { VISION_TIMEOUT_MS, VisionUnavailableError, visionJson, type VisionImage } from "./vision.ts";

export const AI_UNAVAILABLE = "AI check unavailable, estimated";

export type PrecheckDeps = {
  vision?: (prompt: string, schema: object, images: VisionImage[]) => Promise<unknown>;
  timeoutMs?: number;
};

type VisionVerdict = {
  sameSpot: boolean;
  sameSpotReason: string;
  problemGone: boolean;
  problemReason: string;
  sameSpotReasonLocal?: string;
  problemReasonLocal?: string;
};

/** Languages the resident can pick (src/lib/i18n.tsx), named for the model. */
const LANGUAGE_NAMES: Record<string, string> = { es: "Spanish", zh: "Simplified Chinese", hi: "Hindi", bn: "Bengali" };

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

/** The schema, plus the two sentences again in the resident's language when it is not English. */
export function precheckSchema(lang?: string): object {
  if (!lang || !LANGUAGE_NAMES[lang]) return PRECHECK_SCHEMA;
  return {
    ...PRECHECK_SCHEMA,
    properties: { ...PRECHECK_SCHEMA.properties, sameSpotReasonLocal: { type: "string" }, problemReasonLocal: { type: "string" } },
    required: [...PRECHECK_SCHEMA.required, "sameSpotReasonLocal", "problemReasonLocal"],
  };
}

/** Image type from the first bytes; JPEG if unsure. */
export function sniffMime(bytes: Uint8Array): string {
  if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return "image/png";
  if (bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[8] === 0x57 && bytes[9] === 0x45) return "image/webp";
  return "image/jpeg";
}

const sentence = (s: string) => {
  const t = s.trim();
  return t && !/[.!?]$/.test(t) ? `${t}.` : t;
};

/** What the resident reported, as recorded on the issue. The prompt judges the after photo against it. */
export type ReportedProblem = { category: Category; detected?: DetectedIssue[] };

/** One line per detected problem, in English when the record has it. */
function describeProblems(detected: DetectedIssue[] = []): string[] {
  return detected
    .map((d) => {
      const label = (d.label_en || d.label || "").trim();
      const evidence = (d.evidence_en || d.evidence || "").trim();
      if (!label && !evidence) return "";
      return `- ${sentence(label || "Problem")}${evidence ? ` What showed it: ${sentence(evidence)}` : ""}`;
    })
    .filter(Boolean);
}

export function precheckPrompt(problem: ReportedProblem, lang?: string): string {
  const problems = describeProblems(problem.detected);
  const language = lang ? LANGUAGE_NAMES[lang] : undefined;
  return [
    "You check proof of repair for an apartment in New York City.",
    `Image 1 is the BEFORE photo the resident took of a problem (type: ${CATEGORY_LABELS[problem.category]}).`,
    ...(problems.length
      ? ["The problem the resident reported in the before photo:", ...problems]
      : ["The problem is whatever is visibly wrong in image 1 for that type."]),
    "Image 2 is the AFTER photo the landlord says shows the repair.",
    "",
    "sameSpot: true only if image 2 clearly shows the same place as image 1 (same wall, ceiling, pipe, fixture or appliance).",
    "A different angle, zoom, crop or light is fine, and so is a part that was cleaned, repaired or replaced in that same place.",
    "A different room, a different fixture, a stock photo, or a photo that does not show the area is false.",
    "",
    "problemGone answers one question: is the reported problem gone, so that it is no longer visible in image 2?",
    "Look for the signs that showed it in image 1 (for example corrosion, buildup, rust, water, drips, stains, mold, cracks, holes, pests or damage).",
    "true if those signs are gone from that spot in image 2, for example because the part was cleaned, repaired or replaced.",
    "If the problem is a reading on a display or gauge (for example a thermostat showing a temperature below the legal minimum), judge the reading in image 2: true if it no longer shows the problem.",
    "false if any of those signs are still visible, if image 2 does not show the spot where the problem was, or if image 2 is too dark or blurry to tell.",
    "Judge only the reported problem. Do not fail it for unrelated details, and do not guess about things the photo cannot show.",
    "",
    "sameSpotReason and problemReason: one short, plain sentence each that a resident reading in a second language can follow.",
    'In those sentences say "the before photo" and "the after photo", never "image 1" or "image 2".',
    ...(language
      ? [`sameSpotReasonLocal and problemReasonLocal: the same two sentences in ${language}, written for the resident.`]
      : []),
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

export async function precheck(
  before: Uint8Array,
  after: Uint8Array,
  problem: ReportedProblem,
  afterMeta: { lang?: string } = {},
  deps: PrecheckDeps = {},
): Promise<PrecheckResult> {
  let sameSpot: boolean;
  let problemGone: boolean;
  let estimated = false;
  let sameSpotNote = "";
  let problemNote = "";
  let details: PrecheckResult["details"];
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
      const lang = afterMeta.lang;
      const out = await withTimeout(vision(precheckPrompt(problem, lang), precheckSchema(lang), images), deps.timeoutMs ?? VISION_TIMEOUT_MS);
      if (!isVerdict(out)) throw new Error(`vision returned an unexpected shape: ${JSON.stringify(out).slice(0, 200)}`);
      sameSpot = out.sameSpot;
      problemGone = out.problemGone;
      sameSpotNote = sameSpot
        ? `Same spot as the before photo. ${sentence(out.sameSpotReason)}`
        : `This does not look like the same spot as the before photo. ${sentence(out.sameSpotReason)}`;
      problemNote = problemGone
        ? `The problem looks fixed. ${sentence(out.problemReason)}`
        : `The problem still looks visible. ${sentence(out.problemReason)}`;
      const detail = (en: string, local?: string): PrecheckDetail | undefined => {
        if (!en.trim()) return undefined;
        const d: PrecheckDetail = { en: sentence(en) };
        if (lang && lang !== "en" && local?.trim()) d[lang] = sentence(local);
        return d;
      };
      details = {
        sameSpot: detail(out.sameSpotReason, out.sameSpotReasonLocal),
        problemGone: detail(out.problemReason, out.problemReasonLocal),
      };
    } catch (err) {
      if (!(err instanceof VisionUnavailableError)) console.warn("precheck: vision failed, using fixture:", err);
      const est = fixture<{ sameSpot: boolean; problemGone: boolean }>("ai/precheck.json");
      sameSpot = est.sameSpot;
      problemGone = est.problemGone;
      estimated = true;
    }
  }

  const pass = sameSpot && problemGone;
  // What to fix comes first; then what passed.
  const checks: [ok: boolean, text: string][] = [
    [sameSpot, sameSpotNote],
    [problemGone, problemNote],
  ];
  const reasons = [
    ...(estimated ? [AI_UNAVAILABLE] : []),
    ...checks.filter(([ok, t]) => !ok && t).map(([, t]) => t),
    ...checks.filter(([ok, t]) => ok && t).map(([, t]) => t),
  ];
  return { sameSpot, problemGone, pass, reasons, ...(details ? { details } : {}) };
}
