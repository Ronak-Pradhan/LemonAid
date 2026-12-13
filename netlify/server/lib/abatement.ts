// F4 abatement meter: an estimated rent abatement range from past NYC court
// decisions, counted from the date the landlord got notice.
// Table and sources: data/abatement-table.json (research on issue #1).
import { readFileSync } from "node:fs";
import path from "node:path";
import type { AbatementEstimate, Category } from "../../../shared/contract.ts";

export const ABATEMENT_LABEL = "Estimate based on past NYC court decisions. Not legal advice. Keep paying rent.";

export type AbatementRow = { lowPct: number; highPct: number; basis: string; sources: string[] };

// data/ sits at the repo root; resolve it from this file so it works locally
// and inside the Netlify Server bundle (included via includedFiles).
const TABLE_PATH = path.resolve(import.meta.dirname, "../../../data/abatement-table.json");

/** Percent of monthly rent (whole numbers, e.g. 15 = 15%) per category. */
export const abatementTable = JSON.parse(readFileSync(TABLE_PATH, "utf8")) as Record<Category, AbatementRow>;

const DAY_MS = 86_400_000;

/**
 * Daily rent = monthly * 12 / 365. low/high = daily rent * days * pct.
 * Both ends are rounded down to whole dollars (a conservative estimate); this
 * reproduces the spec's example ($2,400 rent, 21 days without hot water -> $248-$414).
 */
export function estimate(category: Category, monthlyRentUsd: number, from: string, now: Date): AbatementEstimate {
  const row = abatementTable[category];
  if (!row) throw new Error(`Unknown category: ${category}`);
  if (!Number.isFinite(monthlyRentUsd) || monthlyRentUsd <= 0) throw new Error("Rent must be a positive number.");
  const start = Date.parse(from);
  if (Number.isNaN(start)) throw new Error(`Bad date: ${from}`);

  const days = Math.max(0, Math.floor((now.getTime() - start) / DAY_MS));
  const owedForPeriod = ((monthlyRentUsd * 12) / 365) * days;
  return {
    lowUsd: Math.floor((owedForPeriod * row.lowPct) / 100),
    highUsd: Math.floor((owedForPeriod * row.highPct) / 100),
    days,
    lowPct: row.lowPct,
    highPct: row.highPct,
    basis: row.basis,
    sources: [...row.sources],
    label: ABATEMENT_LABEL,
  };
}
