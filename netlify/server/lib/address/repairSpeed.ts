// Measured repair speed: days from the tenant's notice to a repair the resident confirmed,
// from LemonAid's own records. Until a building has one, seeded demo numbers (demo: true).
import type { AddressReport, RepairIssue } from "../../../../shared/contract.ts";
import { fixture } from "../mock.ts";
import type { Backend } from "../store.ts";

type RepairSpeed = AddressReport["repairSpeed"];
type Seed = { default: { medianDays: number; confirmedRepairs: number }; byBbl: Record<string, { medianDays: number; confirmedRepairs: number }> };

const DAY_MS = 24 * 60 * 60 * 1000;

export function seededRepairSpeed(bbl: string): RepairSpeed {
  const seed = fixture<Seed>("address/repair-speed.json");
  return { ...(seed.byBbl[bbl] ?? seed.default), demo: true };
}

export function median(values: number[]): number {
  const s = [...values].sort((a, b) => a - b);
  const mid = s.length >> 1;
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}

/** Days from notice (or creation) to the fix the resident confirmed, for one issue. */
export function daysToConfirmedFix(issue: RepairIssue): number | null {
  if (issue.status !== "confirmed") return null;
  const fixed = [...issue.attempts].reverse().find((a) => a.outcome === "confirmed" || a.fixedAt)?.fixedAt;
  const from = Date.parse(issue.noticeSentAt ?? issue.createdAt);
  const to = fixed ? Date.parse(fixed) : NaN;
  if (!Number.isFinite(from) || !Number.isFinite(to) || to < from) return null;
  return (to - from) / DAY_MS;
}

/** Median days to a resident-confirmed fix in this building; seeded demo numbers when there are none. */
export async function measuredRepairSpeed(backend: Backend, bbl: string): Promise<RepairSpeed> {
  const keys = await backend.listKeys("issues/");
  const issues = await Promise.all(keys.map((k) => backend.getJSON<RepairIssue>(k)));
  const days = issues
    .filter((i): i is RepairIssue => i !== null && i.bbl === bbl)
    .map(daysToConfirmedFix)
    .filter((d): d is number => d !== null);
  if (!days.length) return seededRepairSpeed(bbl);
  return { medianDays: Math.max(1, Math.round(median(days))), confirmedRepairs: days.length, demo: false };
}
