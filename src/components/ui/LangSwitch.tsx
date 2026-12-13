import { ChevronDown, Languages } from "lucide-react";
import { LANGS, useLang } from "../../lib/i18n";

export function LangSwitch() {
  const { lang, setLang, t } = useLang();
  return (
    <label className="inline-flex min-h-11 min-w-0 shrink items-center gap-2 rounded-[var(--radius-control)] border border-rule bg-sheet px-3 text-base max-[340px]:px-2">
      <Languages aria-hidden className="size-5 shrink-0 text-ink-2 max-[340px]:hidden" />
      <span className="sr-only">{t("common.language")}</span>
      <span className="relative inline-flex min-w-0 items-center">
        <select
          value={lang}
          onChange={(e) => setLang(e.target.value as typeof lang)}
          className="min-h-10 min-w-0 cursor-pointer appearance-none bg-transparent pr-6 font-semibold focus:outline-none"
        >
          {LANGS.map((l) => (
            <option key={l.code} value={l.code} lang={l.code}>
              {l.native}
            </option>
          ))}
        </select>
        <ChevronDown aria-hidden className="pointer-events-none absolute right-0 size-4 text-ink-2" />
      </span>
    </label>
  );
}
