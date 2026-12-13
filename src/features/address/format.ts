import type { TimelineEvent } from "@shared/contract";
import { formatNumber, intlLocale, pluralForm } from "../../lib/locale.ts";

type T = (key: string) => string;

/** "260 OCEAN PARKWAY, Brooklyn, NY, USA" -> "260 Ocean Parkway, Brooklyn". Drops state, ZIP and country. */
export function prettyAddress(label: string): string {
  const parts = label
    .split(",")
    .map((p) => p.trim())
    .filter((p) => p && !/^(NY|USA|United States)$/i.test(p) && !/^(NY\s+)?\d{5}(-\d{4})?$/i.test(p));
  return parts
    .map((p) => p.toLowerCase().replace(/(^|[\s\-/])([a-z])/g, (_, sep: string, ch: string) => sep + ch.toUpperCase()))
    .join(", ");
}

/** Date-only strings ("2026-11-25") parsed at local noon, so no time zone shifts them to the day before. */
export function parseDay(iso: string): Date {
  return /^\d{4}-\d{2}-\d{2}$/.test(iso) ? new Date(`${iso}T12:00:00`) : new Date(iso);
}

export const formatDay = (iso: string, lang: string, style: "medium" | "long" = "medium") =>
  new Intl.DateTimeFormat(intlLocale(lang), { dateStyle: style }).format(parseDay(iso));

/** Plural-aware string: looks up `${key}.one` / `${key}.other` (Intl.PluralRules) and fills {n}. */
export function plural(t: T, lang: string, key: string, n: number): string {
  return t(`${key}.${pluralForm(lang, n)}`).replace("{n}", formatNumber(n, lang));
}

/** City wording like "WATER LEAK (slow leak, at wall or ceiling)" in sentence case. */
export function sentenceCase(text: string): string {
  const cut = text.indexOf(" (");
  const head = cut < 0 ? text : text.slice(0, cut);
  if (head !== head.toUpperCase()) return text;
  const lower = head.toLowerCase();
  return lower.charAt(0).toUpperCase() + lower.slice(1) + (cut < 0 ? "" : text.slice(cut));
}

/**
 * A timeline event in the reader's language. HPD violations are rebuilt from their
 * class and status; 311 complaints keep the city's own wording as the detail.
 */
export function eventText(t: T, e: TimelineEvent): { main: string; cityText?: string } {
  const cat = t(`cat.${e.category}`);
  if (e.source === "hpd") {
    // Older records carry only the English text: "Other violation (Class C, open)".
    const m = /\(Class (\w+)(?:, (open|closed))?\)$/.exec(e.text);
    const cls = e.violationClass ?? m?.[1];
    const status = e.status ?? (m?.[2] as "open" | "closed" | undefined);
    const bits = [cls && t("event.class").replace("{c}", cls), status && t(`event.${status}`)].filter(Boolean);
    const head = e.category === "other" ? t("event.violationOther") : t("event.violation").replace("{cat}", cat).replace("{catLower}", cat.toLowerCase());
    return { main: `${head}${bits.length ? ` (${bits.join(", ")})` : ""}` };
  }
  if (e.source === "311") {
    const city = sentenceCase(e.text);
    // English readers get the city's wording directly; others get the category first.
    return t("event.cityWording") === "" ? { main: city } : { main: cat, cityText: city };
  }
  return { main: e.source === "tenant" ? e.text : sentenceCase(e.text) };
}
