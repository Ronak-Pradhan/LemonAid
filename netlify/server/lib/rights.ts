// Reads the curated rules in data/rights.json. The LLM never invents law: rules come only from that file.
import { readFileSync } from "node:fs";
import path from "node:path";
import { CATEGORIES, type Category, type Right } from "../../../shared/contract.ts";
import { translateTexts } from "./ai/translate.ts";

type Localized = Record<string, string>;
type Entry = { rule: Localized; what_to_do?: Localized; source_url: string };
type RightsData = { rights: Partial<Record<Category, Entry[]>>; always: Entry[]; newcomer: Entry[] };

// data/ sits at the repo root; resolved from this file so it works inside the Netlify Server bundle.
const DATA_FILE = path.resolve(import.meta.dirname, "../../../data/rights.json");
let cached: RightsData | undefined;
function data(): RightsData {
  cached ??= JSON.parse(readFileSync(DATA_FILE, "utf8")) as RightsData;
  return cached;
}

const SUPPORTED_LANGS = ["en", "es"] as const;

/** Picks the stored language, falling back to English for anything else. */
export function resolveLang(lang: string | undefined): (typeof SUPPORTED_LANGS)[number] {
  const base = (lang ?? "en").toLowerCase().split("-")[0];
  return (SUPPORTED_LANGS as readonly string[]).includes(base) ? (base as "en" | "es") : "en";
}

function toRight(category: Category, entry: Entry, lang: "en" | "es"): Right {
  return {
    category,
    rule: entry.rule[lang] ?? entry.rule.en,
    what_to_do: entry.what_to_do?.[lang] ?? entry.what_to_do?.en ?? "",
    source_url: entry.source_url,
  };
}

export function isCategory(value: unknown): value is Category {
  return typeof value === "string" && (CATEGORIES as readonly string[]).includes(value);
}

/** Rights for the given categories, in request order, plus the always-relevant ones (tagged "other"). */
export function getRights(categories: Category[], lang: string): Right[] {
  const l = resolveLang(lang);
  const table = data().rights;
  const unique = [...new Set(categories.length ? categories : (["other"] as Category[]))];
  const specific = unique.flatMap((c) => (table[c] ?? []).map((e) => toRight(c, e, l)));
  const always = data().always.map((e) => toRight("other", e, l));
  return [...specific, ...always];
}

/** Newcomer traps ("Should I rent here?"): deposit cap, broker fees, move-in condition. */
export function getNewcomerRights(lang: string): Right[] {
  const l = resolveLang(lang);
  return data().newcomer.map((e) => toRight("other", e, l));
}

/** Rights in any language: stored text for en/es, AI translation (cached) for others, English if that fails. */
export async function getRightsLocalized(categories: Category[], lang: string): Promise<Right[]> {
  const base = (lang || "en").toLowerCase().split("-")[0];
  const rights = getRights(categories, base);
  if (resolveLang(base) === base) return rights; // stored language
  const texts = rights.flatMap((r) => [r.rule, r.what_to_do]);
  const out = await translateTexts(texts, base, "rights");
  if (!out) return rights;
  return rights.map((r, i) => ({ ...r, rule: out[2 * i], what_to_do: out[2 * i + 1] }));
}
