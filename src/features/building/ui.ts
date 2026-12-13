export { api } from "../../lib/api";

/** Today's date in New York as YYYY-MM-DD. */
export const todayInNyc = () => new Date().toLocaleDateString("sv-SE", { timeZone: "America/New_York" });

/** Form controls on the building and newcomer screens (same look as the address search). */
export const inputClass =
  "mt-1.5 block min-h-12 w-full rounded-[var(--radius-control)] border-2 border-rule-strong bg-sheet px-4 text-base font-normal text-ink placeholder:text-ink-2/70 focus:border-ink";
export const labelClass = "block font-semibold";
