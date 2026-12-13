// Measured repair speed: days from the tenant's notice to a repair the resident confirmed,
// from LemonAid's own records. Until a building has one, seeded demo numbers (demo: true).
import type { RepairIssue } from "../../../../shared/contract.ts";
import { fixture } from "../mock.ts";
import { getStore, type Backend } from "../store.ts";

export type RepairSpeed = { medianDays: number; confirmedRepairs: number; demo: boolean };

const DAY_MS = 24 * 60 * 60 * 1000;

/** Seeded numbers from fixtures/address/repair-speed.json (per BBL, else "default"), always demo: true. */
export function seededRepairSpeed(bbl: string): RepairSpeed {
  const seeds = fixture<Record<string, RepairSpeed | string>>("address/repair-speed.json");
  const seed = seeds[bbl] ?? seeds.default;
  if (!seed || typeof seed === "string") return { medianDays: 9, confirmedRepairs: 14, demo: true };
  return { medianDays: seed.medianDays, confirmedRepairs: seed.confirmedRepairs, demo: true };
}

function median(values: number[]): number {
  const s = [...values].sort((a, b) => a - b);
  const mid = s.length >> 1;
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}

/** Days from notice (or creation) to the fix the resident confirmed, for one issue. */
export function daysToConfirmedFix(issue: RepairIssue): number | null {
  if (issue.status !== "confirmed") return null;
  const fixed = [...issue.attempts].reverse().find((a) => a.fixedAt)?.fixedAt;
  const from = Date.parse(issue.noticeSentAt ?? issue.createdAt);
  const to = fixed ? Date.parse(fixed) : NaN;
  if (!Number.isFinite(from) || !Number.isFinite(to) || to < from) return null;
  return (to - from) / DAY_MS;
}

/** Median days to a resident-confirmed fix in this building; seeded demo numbers when there are none. */
export async function repairSpeedFor(bbl: string, backend?: Backend): Promise<RepairSpeed> {
  const store = backend ?? (await getStore()).backend;
  const keys = await store.listKeys("issues/");
  const issues = await Promise.all(keys.map((k) => store.getJSON<RepairIssue>(k)));
  const days = issues
    .filter((i): i is RepairIssue => i !== null && i.bbl === bbl)
    .map(daysToConfirmedFix)
    .filter((d): d is number => d !== null);
  if (!days.length) return { medianDays: 0, confirmedRepairs: 0, demo: false };
  return { medianDays: Math.max(1, Math.round(median(days))), confirmedRepairs: days.length, demo: false };
}
