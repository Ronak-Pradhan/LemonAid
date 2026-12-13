import { ExternalLink, Lock } from "lucide-react";
import { Skeleton } from "../../components/ui/index.ts";
import { useEscalateT } from "./strings.ts";

/**
 * The browser String is driving. Live: String's takeover view (the tenant types
 * their contact details there). Replay: the recorded screenshot for the step
 * the run just finished, served by GET /api/issues/:id/escalate/replay/:runId.
 */
export function LiveView({ mode, url, version }: { mode: "replay" | "live"; url?: string; version: number }) {
  const t = useEscalateT();
  return (
    <section aria-labelledby="live-view" className="space-y-2">
      <div className="flex min-h-11 flex-wrap items-center justify-between gap-2">
        <h2 id="live-view" className="text-lg font-bold">
          {t("view.title")}
        </h2>
        {mode === "live" && url && (
          <a
            href={url}
            target="_blank"
            rel="noreferrer"
            className="inline-flex min-h-11 items-center gap-1.5 rounded-md px-1 font-semibold underline-offset-4 hover:underline"
          >
            {t("handoff.openLive")} <ExternalLink aria-hidden className="size-4" />
          </a>
        )}
      </div>
      <div className="overflow-hidden rounded-[var(--radius-surface)] border border-rule bg-sheet">
        <div className="flex items-center gap-3 border-b border-rule bg-paper px-3 py-2">
          <span aria-hidden className="flex gap-1.5">
            <span className="size-2.5 rounded-full bg-rule-strong/60" />
            <span className="size-2.5 rounded-full bg-rule-strong/60" />
            <span className="size-2.5 rounded-full bg-rule-strong/60" />
          </span>
          <span className="flex min-w-0 flex-1 items-center gap-1.5 rounded-full border border-rule bg-sheet px-3 py-1 text-sm text-ink-2">
            <Lock aria-hidden className="size-3.5 shrink-0 text-ok" />
            <span className="truncate">{t("run.practice")}</span>
          </span>
        </div>
        {!url ? (
          <Skeleton className="aspect-[390/490] w-full rounded-none" label={t("view.waiting")} />
        ) : mode === "live" ? (
          <iframe src={url} title={t("view.frame")} allow="clipboard-write" className="block h-[34rem] w-full bg-sheet" />
        ) : (
          <div className="bg-paper">
            <img
              src={`${url}?v=${version}`}
              alt={t("view.alt")}
              width={390}
              height={490}
              className="mx-auto block aspect-[390/490] w-full max-w-[26rem] object-contain"
            />
          </div>
        )}
      </div>
      {mode === "replay" && url && <p className="text-sm text-ink-2">{t("view.sample")}</p>}
    </section>
  );
}
