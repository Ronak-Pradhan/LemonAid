import { describe, expect, it } from "vitest";
import { LANGS, dicts } from "./i18n.tsx";
import { escalateDicts } from "../features/escalate/strings.ts";
import { landlordDicts } from "../features/landlord/strings.ts";
import { proofDicts } from "../features/issue/proofStrings.ts";
import { eventDicts } from "../features/issue/eventStrings.ts";
import { STRINGS as verifiedStrings } from "../features/issue/VerifiedBadge.tsx";

/*
  "If we say we support a language, support it all the way": every language in
  the header menu must have every English key in every dictionary, with the same
  {placeholders}. A missing key would silently fall back to English on screen.
*/
const DICTIONARIES: Record<string, Record<string, Partial<Record<string, string>>>> = {
  shared: dicts,
  escalate: escalateDicts,
  landlord: landlordDicts,
  proof: proofDicts,
  event: eventDicts,
  verified: verifiedStrings,
};

/** Keys that are empty in English on purpose (English readers need no extra line). */
const EMPTY_IN_ENGLISH = new Set(["shared:event.cityWording", "proof:proof.englishNote"]);

/** {catLower} is the same value as {cat}, lowercased for languages that need it mid-sentence (address/format.ts). */
const SAME_VALUE: Record<string, string> = { catLower: "cat" };
const placeholders = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => SAME_VALUE[m[1]] ?? m[1]).sort();

describe.each(Object.entries(DICTIONARIES))("%s dictionary", (name, byLang) => {
  const en = byLang.en as Record<string, string>;

  it.each(LANGS.map((l) => l.code).filter((c) => c !== "en"))("%s has every English key, non-empty, same placeholders", (lang) => {
    const dict = byLang[lang];
    expect(dict, `${name} has no ${lang} dictionary`).toBeDefined();
    const missing: string[] = [];
    const empty: string[] = [];
    const wrongVars: string[] = [];
    for (const [key, source] of Object.entries(en)) {
      const value = dict?.[key];
      if (value === undefined) missing.push(key);
      else if (!value.trim() && (source.trim() || EMPTY_IN_ENGLISH.has(`${name}:${key}`))) empty.push(key);
      else if (placeholders(value).join() !== placeholders(source).join()) wrongVars.push(`${key}: ${value}`);
    }
    expect(missing, `${name}/${lang} is missing keys`).toEqual([]);
    expect(empty, `${name}/${lang} has empty values`).toEqual([]);
    expect(wrongVars, `${name}/${lang} placeholders differ from English`).toEqual([]);
  });

  it("has no em dashes", () => {
    const bad = Object.entries(byLang).flatMap(([lang, d]) =>
      Object.entries(d ?? {})
        .filter(([, v]) => v?.includes("—"))
        .map(([k]) => `${lang}:${k}`),
    );
    expect(bad).toEqual([]);
  });
});
