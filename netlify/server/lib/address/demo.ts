// Saved fallbacks for the String-backed cards (rent, tenant quotes, the demo listing).
// Used when String is not keyed, and for rent and quotes also when the live source fails
// but this ZIP or building has a recorded entry. The run log marks them as saved copies
// (demo: true), and the cards say where the copy came from instead of implying a live fetch.
// Quotes are real recorded posts only: a building with no recorded quote gets none.
import type { AddressReport } from "./report.ts";
import { fixture } from "../mock.ts";

type Recorded<T> = { ms: number; value: T };
type Rent = NonNullable<AddressReport["rent"]>;
type Quote = AddressReport["quotes"][number];

export const DEMO_SUFFIX = " - demo data";

/** Waits the recorded time (capped), so the run log reads like a real run. Honors aborts. */
export function replayDemo<T>(rec: Recorded<T>, signal?: AbortSignal): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => resolve(rec.value), Math.min(rec.ms, 1_800));
    signal?.addEventListener("abort", () => {
      clearTimeout(timer);
      reject(signal.reason);
    }, { once: true });
  });
}

/** Demo rent for a ZIP. exact: only a recorded entry for this ZIP (no citywide default). */
export function demoRent(zip: string | null, opts: { exact?: boolean; signal?: AbortSignal } = {}): Promise<Rent | null> {
  const f = fixture<{ byZip: Record<string, Recorded<Rent>>; default: Recorded<Rent> }>("address/demo-rent.json");
  const rec = (zip && f.byZip[zip]) || (opts.exact ? undefined : f.default);
  return rec ? replayDemo(rec, opts.signal) : Promise.resolve(null);
}

/** Recorded tenant quotes for a building, or none. */
export function demoQuotes(bbl: string, signal?: AbortSignal): Promise<Quote[]> {
  const f = fixture<{ byBbl: Record<string, Recorded<Quote[]>> }>("address/demo-quotes.json");
  const rec = f.byBbl[bbl];
  return rec ? replayDemo(rec, signal) : Promise.resolve([]);
}

/** The day the saved quotes were recorded (YYYY-MM-DD), when the fixture says. */
export function demoQuotesSavedAt(): string | undefined {
  return fixture<{ recordedAt?: string }>("address/demo-quotes.json").recordedAt;
}

export function hasDemoQuotes(bbl: string): boolean {
  return Boolean(fixture<{ byBbl: Record<string, unknown> }>("address/demo-quotes.json").byBbl[bbl]);
}

export function hasDemoRent(zip: string | null): boolean {
  return Boolean(zip && fixture<{ byZip: Record<string, unknown> }>("address/demo-rent.json").byZip[zip]);
}

export type DemoListing = { address: string; lister: string };

/** The demo listing for a URL (fixtures/address/listings.json), or null when it is not one. */
export function demoListing(key: string): DemoListing | null {
  const entry = fixture<Record<string, string | Partial<DemoListing>>>("address/listings.json")[key];
  if (!entry) return null;
  if (typeof entry === "string") return { address: entry, lister: "" };
  if (!entry.address) return null;
  return { address: entry.address, lister: entry.lister ?? "" };
}
