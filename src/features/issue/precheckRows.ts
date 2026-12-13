import type { PrecheckResult } from "@shared/contract";

/*
  The four photo checks as rows the screens can label in any language. The
  booleans are the codes; the model's own sentence for "same spot" and "problem
  gone" comes from `details` in the reader's language when the server has it,
  else in English (older records: parsed out of the English `reasons`).
*/

export type CheckKey = "sameSpot" | "problemGone" | "notReused" | "fresh";
export type CheckRow = {
  check: CheckKey;
  ok: boolean;
  /** i18n key for the row label, e.g. "precheck.problemGone.fail". */
  label: string;
  /** The model's sentence (already in a language), when there is one. */
  detail?: string;
  /** i18n key for a fixed sentence (a retake hint, or "no before photo"). */
  detailKey?: string;
};

/** Marker the server adds when the model was down (netlify/server/lib/ai/precheck.ts). */
export const AI_UNAVAILABLE = "AI check unavailable, estimated";

const PREFIXES: Record<"sameSpot" | "problemGone", string[]> = {
  sameSpot: ["Same spot as the before photo.", "This does not look like the same spot as the before photo."],
  problemGone: ["The problem looks fixed.", "The problem still looks visible."],
};
const NO_BEFORE = "We could not find the before photo";

/** The model sentence inside an old English reason ("Same spot as the before photo. <sentence>"). */
function fromReasons(reasons: string[], check: "sameSpot" | "problemGone"): string | undefined {
  for (const r of reasons) {
    const prefix = PREFIXES[check].find((p) => r.startsWith(p));
    if (prefix) return r.slice(prefix.length).trim() || undefined;
  }
  return undefined;
}

/** Rows for one pre-check, failed checks first (what to fix), then the ones that passed. */
export function precheckRows(p: PrecheckResult, lang: string): { rows: CheckRow[]; estimated: boolean } {
  // Only the AI checks are shown; freshness and reuse checks are off.
  const okBy: Partial<Record<CheckKey, boolean>> = { sameSpot: p.sameSpot, problemGone: p.problemGone };
  const rows = (Object.keys(okBy) as CheckKey[]).map((check): CheckRow => {
    const ok = okBy[check] ?? true;
    const row: CheckRow = { check, ok, label: `precheck.${check}.${ok ? "ok" : "fail"}` };
    if (check === "sameSpot" || check === "problemGone") {
      const d = p.details?.[check];
      row.detail = d ? (d[lang] ?? d.en) : fromReasons(p.reasons, check);
      if (check === "sameSpot" && !ok && !row.detail && p.reasons.some((r) => r.startsWith(NO_BEFORE))) row.detailKey = "precheck.noBefore";
    } else if (!ok) {
      row.detailKey = `precheck.hint.${check}`;
    }
    return row;
  });
  return { rows: [...rows.filter((r) => !r.ok), ...rows.filter((r) => r.ok)], estimated: p.reasons.includes(AI_UNAVAILABLE) };
}
