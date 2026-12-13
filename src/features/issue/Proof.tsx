import type { ReactNode } from "react";
import { Check, ImageOff, X } from "lucide-react";
import { cx } from "../../components/ui/index.ts";
import { useLang } from "../../lib/i18n.tsx";

/** Rubber stamp on the after photo: the 3-second proof-of-repair shot. */
export function Stamp({ pass, className }: { pass: boolean; className?: string }) {
  const { t } = useLang();
  const Icon = pass ? Check : X;
  return (
    <span
      className={cx(
        "inline-flex animate-[stamp-in_420ms_var(--ease-out)_both] items-center gap-1 rounded-md border-[3px] bg-sheet/95 px-2 py-0.5 text-sm font-black tracking-widest uppercase -rotate-6",
        pass ? "border-ok text-ok" : "border-alert text-alert",
        className,
      )}
    >
      <Icon aria-hidden className="size-4" strokeWidth={3.5} /> {pass ? t("stamp.pass") : t("stamp.fail")}
    </span>
  );
}

function Tile({ src, label, children }: { src?: string; label: string; children?: ReactNode }) {
  const { t } = useLang();
  return (
    <figure className="relative aspect-[4/3] overflow-hidden rounded-[var(--radius-control)] border border-rule bg-paper">
      {src ? (
        <img src={src} alt={label} className="size-full object-cover" />
      ) : (
        <div className="grid size-full place-items-center text-ink-2">
          <span className="flex flex-col items-center gap-1 text-sm">
            <ImageOff aria-hidden className="size-6" /> {t("issue.noPhoto")}
          </span>
        </div>
      )}
      <figcaption className="absolute top-2 left-2 rounded-md bg-ink/85 px-2 py-0.5 text-xs font-bold tracking-wide text-white uppercase">{label}</figcaption>
      {children}
    </figure>
  );
}

/** Before and after side by side, with the pre-check stamp on the after photo. */
export function PhotoPair({ before, after, pass }: { before?: string; after?: string; pass?: boolean }) {
  const { t } = useLang();
  return (
    <div className="grid grid-cols-2 gap-2">
      <Tile src={before} label={t("issue.before")} />
      <Tile src={after} label={t("issue.after")}>
        {pass !== undefined && <Stamp pass={pass} className="absolute right-2 bottom-2" />}
      </Tile>
    </div>
  );
}
