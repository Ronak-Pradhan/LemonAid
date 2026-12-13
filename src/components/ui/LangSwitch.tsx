import { Languages } from "lucide-react";
import { LANGS, useLang } from "../../lib/i18n";

export function LangSwitch() {
  const { lang, setLang, t } = useLang();
  return (
    <label className="inline-flex min-h-11 items-center gap-2 rounded-[var(--radius-control)] border border-rule bg-sheet px-3 text-base">
      <Languages aria-hidden className="size-5 text-ink-2" />
      <span className="sr-only">{t("common.language")}</span>
      <select
        value={lang}
        onChange={(e) => setLang(e.target.value as typeof lang)}
        className="min-h-10 cursor-pointer bg-transparent font-semibold focus:outline-none"
      >
        {LANGS.map((l) => (
          <option key={l.code} value={l.code} lang={l.code}>
            {l.native}
          </option>
        ))}
      </select>
    </label>
  );
}
