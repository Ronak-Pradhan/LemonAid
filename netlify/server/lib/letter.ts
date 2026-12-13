// Deterministic landlord letter (no LLM): predictable, reviewable wording.
// English goes to the landlord; the Spanish copy is for the tenant's understanding.
import type { Category, DetectedIssue, LetterRequest, LetterResponse } from "../../../shared/contract.ts";

type Lang = "en" | "es";

const LEGAL_LINES: Partial<Record<Category, Record<Lang, string>>> = {
  heat_hot_water: {
    en: "During heat season (October 1 to May 31), the apartment must be at least 68°F from 6 AM to 10 PM when it is below 55°F outside, and at least 62°F from 10 PM to 6 AM. Hot water must be at least 120°F all year.",
    es: "Durante la temporada de calefacción (1 de octubre al 31 de mayo), el apartamento debe estar a por lo menos 68°F de 6 AM a 10 PM cuando afuera hace menos de 55°F, y a por lo menos 62°F de 10 PM a 6 AM. El agua caliente debe estar a por lo menos 120°F todo el año.",
  },
  mold_leak: {
    en: "NYC Local Law 55 requires you to correct mold and its underlying cause, such as leaks, using safe work practices.",
    es: "La Ley Local 55 de NYC le exige corregir el moho y su causa, como las filtraciones, con prácticas de trabajo seguras.",
  },
  pests: {
    en: "NYC Local Law 55 requires you to correct pest infestations and the conditions that allow them, using safe pest management.",
    es: "La Ley Local 55 de NYC le exige corregir las plagas y las condiciones que las permiten, con control de plagas seguro.",
  },
  lead_paint: {
    en: "Peeling paint in older buildings must be presumed to contain lead and must be repaired using safe work practices under NYC Local Law 1.",
    es: "En edificios antiguos se presume que la pintura pelada contiene plomo y debe repararse con prácticas de trabajo seguras según la Ley Local 1 de NYC.",
  },
  safety_structural: {
    en: "Each apartment must have working smoke and carbon monoxide detectors, and the building must be kept safe and in good repair.",
    es: "Cada apartamento debe tener detectores de humo y de monóxido de carbono que funcionen, y el edificio debe mantenerse seguro y en buen estado.",
  },
};

type Strings = { to: string; re: string; greeting: string; intro: string; law: string; ask: string; closing: string; name: string; apt: string };

const T: Record<Lang, Strings> = {
  en: {
    to: "To: Owner / Managing Agent",
    re: "Re: Request for repairs at {addr}",
    greeting: "Dear Owner or Managing Agent,",
    intro: "I am the tenant at {addr}. I am writing to formally request repairs for the following conditions in my apartment:",
    law: "These conditions affect my health and safety. Under New York's warranty of habitability (Real Property Law 235-b) and the NYC Housing Maintenance Code, you are responsible for correcting them.",
    ask: "Please contact me within 7 days to schedule the repairs. I am keeping a record of these conditions, including dated photos. If they are not corrected, I may file a complaint with 311.",
    closing: "Sincerely,",
    name: "[Your name]",
    apt: "Apartment",
  },
  es: {
    to: "Para: Propietario / Agente administrador",
    re: "Asunto: Solicitud de reparaciones en {addr}",
    greeting: "Estimado propietario o agente administrador:",
    intro: "Resido en {addr}. Le escribo para solicitar formalmente reparaciones de las siguientes condiciones en mi apartamento:",
    law: "Estas condiciones afectan mi salud y seguridad. Según la garantía de habitabilidad de Nueva York (Ley de Bienes Raíces 235-b) y el Código de Mantenimiento de Viviendas de NYC, usted es responsable de corregirlas.",
    ask: "Por favor, comuníquese conmigo dentro de 7 días para programar las reparaciones. Estoy guardando un registro de estas condiciones, incluidas fotos con fecha. Si no se corrigen, puedo presentar una queja al 311.",
    closing: "Atentamente,",
    name: "[Su nombre]",
    apt: "Apartamento",
  },
};

function formatDate(locale: string, now: Date): string {
  try {
    return now.toLocaleDateString(locale, { year: "numeric", month: "long", day: "numeric", timeZone: "America/New_York" });
  } catch {
    return now.toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric", timeZone: "America/New_York" });
  }
}

type Pack = { locale: string; t: Strings; legal: (c: Category) => string | undefined; english: boolean };

function render(pack: Pack, req: LetterRequest, issues: DetectedIssue[], now: Date): string {
  const { t } = pack;
  const addr = req.unit ? `${req.address}, ${t.apt} ${req.unit}` : req.address;
  const fill = (s: string) => s.split("{addr}").join(addr);
  const list = issues.map((i, n) => {
    const label = pack.english ? i.label_en || i.label : i.label;
    const evidence = pack.english ? i.evidence_en || i.evidence : i.evidence;
    return `${n + 1}. ${label}${evidence ? `: ${evidence}` : ""}`;
  });
  const categories = [...new Set(issues.map((i) => i.category))];
  const legal = categories.map((c) => pack.legal(c)).filter(Boolean) as string[];
  return [
    formatDate(pack.locale, now), "", t.to, fill(t.re), "", t.greeting, "", fill(t.intro), "", ...list, "",
    t.law, ...legal.flatMap((line) => ["", line]), "", t.ask, "", t.closing, req.tenant_name?.trim() || t.name,
  ].join("\n");
}

const pack = (lang: Lang): Pack => ({
  locale: lang === "es" ? "es-US" : "en-US",
  t: T[lang],
  legal: (c) => LEGAL_LINES[c]?.[lang],
  english: lang === "en",
});

/** Synchronous letter for the stored languages (en for the landlord, es copy). */
export function buildLetter(req: LetterRequest, now = new Date()): LetterResponse {
  const base = (req.lang || "en").toLowerCase().split("-")[0];
  const letter_en = render(pack("en"), req, req.issues, now);
  // The English letter uses label_en / evidence_en; the tenant's copy uses their language.
  return base === "es" ? { letter_en, letter_translated: render(pack("es"), req, req.issues, now) } : { letter_en };
}

/** Date locale per language; Western digits like the rest of the letter (same choice as src/lib/locale.ts). */
const LETTER_LOCALES: Record<string, string> = { zh: "zh-CN", hi: "hi-IN", bn: "bn-BD-u-nu-latn", ur: "ur-PK-u-nu-latn" };

/**
 * Tenant's copy in any other language: template sentences come from `translate` (cached, so no
 * AI call at letter time once warmed); problem descriptions come from the photo analysis, which
 * is already in the tenant's language. Returns undefined if translation is unavailable.
 */
export async function buildTranslatedCopy(
  req: LetterRequest,
  lang: string,
  translate: (texts: string[]) => Promise<string[] | null>,
  now = new Date(),
): Promise<string | undefined> {
  const keys = Object.keys(T.en) as (keyof Strings)[];
  const cats = Object.keys(LEGAL_LINES) as Category[];
  const source = [...keys.map((k) => T.en[k]), ...cats.map((c) => LEGAL_LINES[c]!.en)];
  const out = await translate(source);
  if (!out) return undefined;
  const t = Object.fromEntries(keys.map((k, i) => [k, out[i]])) as Strings;
  if (!t.re.includes("{addr}") || !t.intro.includes("{addr}")) return undefined; // placeholder lost: don't risk it
  const legalMap = Object.fromEntries(cats.map((c, i) => [c, out[keys.length + i]])) as Partial<Record<Category, string>>;
  return render({ locale: LETTER_LOCALES[lang] ?? lang, t, legal: (c) => legalMap[c], english: false }, req, req.issues, now);
}
