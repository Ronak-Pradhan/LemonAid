import { useState } from "react";
import { Check, Copy, Printer } from "lucide-react";
import type { LetterResponse } from "@shared/contract";
import { Button } from "../../components/ui/index.ts";
import { LANGS, useT } from "../../lib/i18n.tsx";

/** The landlord letter as paper: serif, English to send, tenant's language to read. */
export function Letter({ letter, lang }: { letter: LetterResponse; lang: string }) {
  const t = useT();
  const [view, setView] = useState<"en" | "mine">("en");
  const [copied, setCopied] = useState<"" | "done" | "failed">("");
  const translated = lang !== "en" && letter.letter_translated ? letter.letter_translated : "";
  const showMine = view === "mine" && !!translated;
  const langName = LANGS.find((l) => l.code === lang)?.native ?? lang;

  const tab = (active: boolean) =>
    `min-h-11 rounded-[8px] px-4 font-semibold ${active ? "bg-ink text-white" : "text-ink hover:bg-paper"}`;

  return (
    <div className="space-y-3">
      {translated && (
        <div role="tablist" aria-label="Letter language" className="grid grid-cols-2 gap-1 rounded-[var(--radius-control)] border border-rule bg-sheet p-1 sm:inline-grid">
          <button role="tab" aria-selected={!showMine} className={tab(!showMine)} onClick={() => setView("en")}>
            {t("letter.tab.en")}
          </button>
          <button role="tab" aria-selected={showMine} className={tab(showMine)} onClick={() => setView("mine")}>
            {t("letter.tab.mine").replace("{lang}", langName)}
          </button>
        </div>
      )}
      <article
        lang={showMine ? lang : "en"}
        className="rounded-[4px] border border-rule border-t-4 border-t-ink bg-sheet px-5 py-7 font-serif text-[1.0625rem] leading-[1.7] sm:px-10 sm:py-10"
      >
        <div className="max-w-[62ch] whitespace-pre-wrap">{showMine ? translated : letter.letter_en}</div>
      </article>
      {showMine && <p className="text-ink-2">{t("letter.readOnly")}</p>}
      <div className="flex flex-wrap gap-2">
        <Button
          variant="secondary"
          icon={copied === "done" ? <Check aria-hidden className="size-5" /> : <Copy aria-hidden className="size-5" />}
          onClick={() => navigator.clipboard?.writeText(letter.letter_en).then(() => setCopied("done"), () => setCopied("failed"))}
        >
          {copied === "done" ? t("letter.copied") : t("letter.copy")}
        </Button>
        <Button variant="secondary" icon={<Printer aria-hidden className="size-5" />} onClick={() => window.print()}>
          {t("letter.print")}
        </Button>
      </div>
      {copied === "failed" && <p role="alert" className="text-alert">{t("letter.copyFailed")}</p>}
    </div>
  );
}
