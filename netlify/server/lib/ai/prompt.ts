// Provider-neutral prompt + output validation for photo analysis.
import { CATEGORIES, type AnalyzeResponse, type DetectedIssue, type Severity } from "../../../../shared/contract.ts";

const LANG_NAMES: Record<string, string> = {
  en: "English", es: "Spanish", zh: "Chinese (Simplified)", hi: "Hindi", bn: "Bengali", ur: "Urdu",
  ru: "Russian", ar: "Arabic", fr: "French", ht: "Haitian Creole", ko: "Korean", pt: "Portuguese",
};

export function languageName(lang: string): string {
  const base = (lang || "en").toLowerCase().split("-")[0];
  return LANG_NAMES[base] ?? lang;
}

function nycDate(now: Date): string {
  return now.toLocaleDateString("en-US", { weekday: "long", year: "numeric", month: "long", day: "numeric", timeZone: "America/New_York" });
}

export function analyzePrompt(lang: string, now: Date = new Date()): string {
  return `You help New York City tenants document housing problems for their landlord.
Look at the photo and list every housing-condition problem that is clearly visible and that a tenant could ask the landlord to fix.

Categories:
- heat_hot_water: broken radiator, heater, boiler, thermostat showing a cold apartment, no hot water
- mold_leak: mold, mildew, water stains, active leaks, water damage, wet or bubbling walls/ceilings
- pests: mice, rats, roaches, bedbugs, droppings, gnaw marks, nests
- plumbing: broken toilet, sink, pipes, drains, faucets, sewage
- electrical: exposed wiring, broken outlets or switches, scorch marks, dangling fixtures
- lead_paint: peeling, chipping or cracking paint
- safety_structural: missing smoke/CO detector, broken locks or doors, holes in walls/floors, damaged stairs, broken windows, collapsed ceiling
- other: any other clear housing-condition problem

Thermostats and thermometers: if one is visible, read the temperature (and the time, if shown). Today is ${nycDate(now)} in New York City.
NYC heat season runs October 1 to May 31. During heat season, indoor temperature must be at least 68°F from 6 AM to 10 PM (when it is below 55°F outside, as is typical in winter) and at least 62°F from 10 PM to 6 AM.
If the reading is below the minimum that applies, report a high-severity heat_hot_water issue, and in "evidence" state the reading, the time if visible, and the minimum it falls below (e.g. "Thermostat shows 65°F at 8:54 AM, below the 68°F daytime minimum"). If no time is shown, compare against 68°F. Outside heat season, only report heat if something is clearly broken.

Severity: high = health or safety hazard now (large mold, active leak, infestation, exposed wiring, no heat); medium = needs repair soon; low = minor.
Rules:
- Only report what you can actually see. Do not guess hidden causes. If you see no housing problem, return an empty issues list.
- "evidence" describes what in the photo shows the problem, in one short sentence.
- confidence is your probability (0 to 1) that the problem is real.
- Write "label", "evidence" and "summary" in ${languageName(lang)}. Also give "label_en" and "evidence_en": the same label and evidence in English (they go into a letter to the landlord). Keep the category values in English exactly as listed.
- The summary is 1-2 plain sentences for someone with no legal knowledge. Do not give legal advice and never say anything is "safe".`;
}

/** JSON schema for the model's output, in plain JSON Schema (each adapter adapts it). */
export const ANALYZE_SCHEMA = {
  type: "object",
  properties: {
    issues: {
      type: "array",
      items: {
        type: "object",
        properties: {
          category: { type: "string", enum: [...CATEGORIES] },
          label: { type: "string" },
          severity: { type: "string", enum: ["low", "medium", "high"] },
          evidence: { type: "string" },
          confidence: { type: "number" },
          label_en: { type: "string" },
          evidence_en: { type: "string" },
        },
        required: ["category", "label", "severity", "evidence", "confidence", "label_en", "evidence_en"],
        additionalProperties: false,
      },
    },
    summary: { type: "string" },
  },
  required: ["issues", "summary"],
  additionalProperties: false,
} as const;

const SEVERITIES: Severity[] = ["low", "medium", "high"];
const SEVERITY_RANK: Record<Severity, number> = { high: 0, medium: 1, low: 2 };

/** Never trust model output: coerce into the contract, drop anything invalid, sort by severity. */
export function sanitizeAnalysis(raw: unknown): AnalyzeResponse {
  const obj = (raw ?? {}) as { issues?: unknown; summary?: unknown };
  const issues: DetectedIssue[] = (Array.isArray(obj.issues) ? obj.issues : [])
    .map((i) => i as Record<string, unknown>)
    .filter((i) => (CATEGORIES as readonly string[]).includes(String(i.category)))
    .map((i) => ({
      category: i.category as DetectedIssue["category"],
      label: String(i.label ?? "").slice(0, 120),
      severity: SEVERITIES.includes(i.severity as Severity) ? (i.severity as Severity) : "medium",
      evidence: String(i.evidence ?? "").slice(0, 300),
      confidence: Math.min(1, Math.max(0, Number(i.confidence) || 0)),
      label_en: String(i.label_en ?? i.label ?? "").slice(0, 120),
      evidence_en: String(i.evidence_en ?? i.evidence ?? "").slice(0, 300),
    }))
    .filter((i) => i.label && i.confidence >= 0.3)
    .sort((a, b) => SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity] || b.confidence - a.confidence);
  return { issues, summary: String(obj.summary ?? "").slice(0, 600) };
}
