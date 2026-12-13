// Translates curated English text into the tenant's language.
// Cached per string, per language, per namespace:
//   data/translations/rights/<lang>.json  committed (static legal text, pre-translated, instant on stage)
//   (letters reuse the "rights" namespace: only fixed template sentences are translated, never addresses or names)
// Any failure returns null so callers fall back to English instead of breaking the page.
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { isMock } from "../mock.ts";
import { llmJson } from "./index.ts";
import { languageName } from "./prompt.ts";
import { projectFile } from "../paths.ts";

export type Namespace = "rights";

// data/ sits at the repo root; resolved from this file so it works inside the Netlify Server bundle.
const ROOT = projectFile("data/translations");
const memory = new Map<string, Record<string, string>>();

const SCHEMA = {
  type: "object",
  properties: { translations: { type: "array", items: { type: "string" } } },
  required: ["translations"],
  additionalProperties: false,
} as const;

function prompt(texts: string[], lang: string): string {
  return `Translate each string in the JSON array below from English into ${languageName(lang)}, for a tenant in New York City with no legal background.
Rules:
- Keep the meaning exact. Do not add, drop or soften anything. This is legal information.
- Keep these exactly as written, in Western digits: numbers, temperatures with their unit (68°F stays 68°F, never just "degrees"), times (6 AM), phone numbers, URLs, street addresses, people's names, and law names with their numbers (like "Local Law 55", "Real Property Law 223-b", "311", "FARE Act"). You may add a short translation in parentheses after a law name.
- Translate month names fully (May 31 becomes the full date in the target language).
- Keep line breaks exactly as they are.
- Use plain, everyday words.
Return {"translations": [...]} with exactly ${texts.length} strings, in the same order.

${JSON.stringify(texts)}`;
}

async function load(ns: Namespace, lang: string): Promise<Record<string, string>> {
  const k = `${ns}/${lang}`;
  const hit = memory.get(k);
  if (hit) return hit;
  let table: Record<string, string> = {};
  try {
    table = JSON.parse(await readFile(path.join(ROOT, ns, `${lang}.json`), "utf8"));
  } catch {
    // no cache yet
  }
  memory.set(k, table);
  return table;
}

async function save(ns: Namespace, lang: string, table: Record<string, string>): Promise<void> {
  try {
    await mkdir(path.join(ROOT, ns), { recursive: true });
    await writeFile(path.join(ROOT, ns, `${lang}.json`), JSON.stringify(table, null, 2) + "\n");
  } catch {
    // read-only filesystem (deployed server): memory cache only
  }
}

/** Translations in the same order as `texts`, or null if translation is unavailable. */
export async function translateTexts(texts: string[], lang: string, ns: Namespace): Promise<string[] | null> {
  const table = await load(ns, lang);
  const missing = [...new Set(texts.filter((t) => t.trim() && !(t in table)))];
  if (missing.length) {
    if (isMock("ai")) return null;
    // Small parallel batches: one big batch can exceed the provider timeout (seen with Bengali).
    const BATCH = 6;
    const batches: string[][] = [];
    for (let i = 0; i < missing.length; i += BATCH) batches.push(missing.slice(i, i + BATCH));
    try {
      const results = await Promise.all(
        batches.map(async (batch) => {
          const raw = (await llmJson(prompt(batch, lang), SCHEMA, [], { quality: true })) as { translations?: unknown };
          const out = Array.isArray(raw.translations) ? raw.translations.map((t) => String(t ?? "")) : [];
          if (out.length !== batch.length || out.some((t) => !t.trim())) throw new Error("translation count mismatch");
          return out;
        }),
      );
      batches.forEach((batch, b) => batch.forEach((t, i) => (table[t] = results[b][i])));
      await save(ns, lang, table);
    } catch (err) {
      console.error("[translate]", ns, lang, String(err).slice(0, 200));
      return null;
    }
  }
  return texts.map((t) => (t.trim() ? table[t] : t));
}
