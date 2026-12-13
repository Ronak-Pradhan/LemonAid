/*
  The landlord's repair list lives on their own device: every landlord link they
  open is remembered here (id and link key), so /landlord can show all of them
  without an account. Storage can be missing or full, so every call is guarded.
*/
export type SavedRepair = { id: string; token: string; seenAt: string };

const KEY = "lemonaid.landlord.repairs";

export function savedRepairs(): SavedRepair[] {
  try {
    const list = JSON.parse(localStorage.getItem(KEY) ?? "[]") as SavedRepair[];
    return Array.isArray(list) ? list.filter((r) => r && typeof r.id === "string" && typeof r.token === "string") : [];
  } catch {
    return [];
  }
}

export function rememberRepair(id: string, token: string, now = new Date()): void {
  try {
    const rest = savedRepairs().filter((r) => r.id !== id);
    localStorage.setItem(KEY, JSON.stringify([{ id, token, seenAt: now.toISOString() }, ...rest].slice(0, 50)));
  } catch {
    // private mode or full storage: the list just stays as it was
  }
}

export type LandlordStage = "new" | "progress" | "wait" | "done";

/** The four words a landlord needs: New, In progress, Waiting for the tenant, Fixed. */
export function stageOf(status: string, claimedAt?: string): LandlordStage {
  if (status === "confirmed" || status === "not_disputed") return "done";
  if (status === "fixed_pending") return "wait";
  if (!claimedAt) return "new";
  return "progress";
}
