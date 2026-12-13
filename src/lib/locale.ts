import type { Lang } from "./i18n.tsx";

/*
  The Intl locale behind each app language, for every number, date, currency and
  plural. US regions for English and Spanish (New York readers). Bengali uses
  bn-BD (most Bengali-speaking New Yorkers are Bangladeshi) with Western digits,
  so dates and amounts match the apartment numbers, temperatures, "311" and the
  rights text, which keep Western digits on purpose.
*/
const LOCALES: Record<Lang, string> = {
  en: "en-US",
  es: "es-US",
  zh: "zh-CN",
  hi: "hi-IN",
  bn: "bn-BD-u-nu-latn",
  ur: "ur-PK-u-nu-latn",
};

export function intlLocale(lang: string): string {
  return LOCALES[lang as Lang] ?? LOCALES.en;
}

/** "one" or "other" for `n` in `lang` (CLDR rules: Hindi and Bengali treat 0 as "one", Chinese has only "other"). */
export function pluralForm(lang: string, n: number): "one" | "other" {
  return new Intl.PluralRules(intlLocale(lang)).select(n) === "one" ? "one" : "other";
}

/** A whole number in the reader's digits and grouping. */
export function formatNumber(n: number, lang: string): string {
  return new Intl.NumberFormat(intlLocale(lang)).format(n);
}

/**
 * US dollars with the reader's digits and grouping, and always "$" in front
 * ("$1,234"). CLDR puts the sign after the amount for Bengali ("1,234$"), which
 * reads oddly for prices New Yorkers see as "$1,234" everywhere.
 */
export function formatCurrency(n: number, lang: string, fractionDigits?: number): string {
  const parts = new Intl.NumberFormat(intlLocale(lang), {
    style: "currency",
    currency: "USD",
    currencyDisplay: "narrowSymbol",
    ...(fractionDigits === undefined ? {} : { minimumFractionDigits: fractionDigits, maximumFractionDigits: fractionDigits }),
  }).formatToParts(n);
  const sign = parts.findIndex((p) => p.type === "currency");
  if (sign < parts.findIndex((p) => p.type === "integer")) return parts.map((p) => p.value).join("");
  const amount = parts.filter((p, i) => i !== sign && !(p.type === "literal" && Math.abs(i - sign) === 1));
  const minus = amount[0]?.type === "minusSign" ? amount[0].value : "";
  return `${minus}$${amount.slice(minus ? 1 : 0).map((p) => p.value).join("")}`;
}
