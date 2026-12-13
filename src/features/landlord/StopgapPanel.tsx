import { useCallback, useEffect, useRef, useState } from "react";
import { CreditCard, Droplets, ExternalLink, Heater } from "lucide-react";
import type { Category, StopgapItem, StopgapModeResponse, StopgapStartResponse } from "@shared/contract";
import { MOCK_STOPGAP_SESSION_PREFIX, STOPGAP_PRICE_CENTS } from "@shared/contract";
import { Badge, Button, Card, PaymentConfirmed } from "../../components/ui/index.ts";
import { api } from "../../lib/api.ts";
import { formatCurrency } from "../../lib/locale.ts";
import type { LandlordPanelProps } from "./slots.ts";
import { useLandlordT } from "./strings.ts";

/** The stopgap that fits the problem. Other categories get no panel. */
const ITEM_FOR: Partial<Record<Category, StopgapItem>> = {
  heat_hot_water: "space_heater",
  mold_leak: "leak_tray",
  plumbing: "leak_tray",
};

export function stopgapItemFor(category: Category): StopgapItem | undefined {
  return ITEM_FOR[category];
}

const ICON: Record<StopgapItem, typeof Heater> = { space_heater: Heater, leak_tray: Droplets };
const POLL_MS = 4000;

function formatCents(cents: number, lang: string) {
  return formatCurrency(cents / 100, lang, 2);
}

/** Whether checkout is the real Bilt staging or the mock, so the label is honest before anyone pays. */
function useCheckoutMode() {
  const [mode, setMode] = useState<StopgapModeResponse["mode"] | null>(null);
  useEffect(() => {
    let alive = true;
    api<StopgapModeResponse>("/api/stopgap/mode").then(
      (r) => alive && setMode(r.mode),
      () => alive && setMode("mock"),
    );
    return () => {
      alive = false;
    };
  }, []);
  return mode;
}

/*
  Send a stopgap via Bilt Checkout (T14). Opens a real Bilt Checkout staging
  session in a new tab, then asks our server to read the session until Bilt says
  it is paid. "Paid through Bilt" only ever comes from that server read. A
  stopgap never changes the repair status.
*/
export function StopgapPanel({ issue, token }: LandlordPanelProps) {
  const { lang, t } = useLandlordT();
  const mode = useCheckoutMode();
  const item = stopgapItemFor(issue.category);
  const stopgap = item ? issue.stopgaps.filter((s) => s.item === item).at(-1) : undefined;
  const pending = stopgap?.status === "pending";
  const paid = stopgap?.status === "paid";
  // A started stopgap is labeled by its own session; before that, by the server's mode.
  const demo = stopgap ? stopgap.checkoutSessionId.startsWith(MOCK_STOPGAP_SESSION_PREFIX) : mode === "mock";
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [blocked, setBlocked] = useState(false);
  const [hostedUrl, setHostedUrl] = useState("");
  // Animate only when the payment goes through while this screen is open.
  const wasPaid = useRef(paid);
  const [justPaid, setJustPaid] = useState(false);
  useEffect(() => {
    if (paid && !wasPaid.current) setJustPaid(true);
    wasPaid.current = paid;
  }, [paid]);
  const base = `/api/issues/${encodeURIComponent(issue.id)}`;
  const auth = `t=${encodeURIComponent(token)}`;

  const poll = useCallback(() => {
    if (!stopgap) return;
    // The new state reaches every screen over the socket; errors just wait for the next round.
    api(`${base}/stopgap/${encodeURIComponent(stopgap.id)}?${auth}`).catch(() => {});
  }, [base, auth, stopgap]);

  useEffect(() => {
    if (!pending) return;
    // Keeps going while the landlord is in the Bilt tab; checks right away on coming back.
    const timer = setInterval(poll, POLL_MS);
    const onVisible = () => document.visibilityState === "visible" && poll();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [pending, poll]);

  if (!item) return null;
  const Icon = ICON[item];

  // Creates the real Bilt Checkout session (staging), then stays on this page:
  // Bilt's staging checkout never completes a test payment, so the payment step is simulated.
  async function pay() {
    setBusy(true);
    setError("");
    setBlocked(false);
    try {
      const res = await api<StopgapStartResponse>(`${base}/stopgap?${auth}`, { method: "POST", json: { item } });
      setHostedUrl(res.hostedUrl ?? "");
    } catch (e) {
      setError(e instanceof Error && e.message ? e.message : t("ll.failed"));
    } finally {
      setBusy(false);
    }
  }

  async function simulate() {
    if (!stopgap) return;
    setBusy(true);
    setError("");
    try {
      await api(`${base}/stopgap/${encodeURIComponent(stopgap.id)}/simulate?${auth}`, { method: "POST" });
    } catch (e) {
      setError(e instanceof Error && e.message ? e.message : t("ll.failed"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card as="section" aria-labelledby="stopgap-title" className="space-y-4">
      <header className="space-y-2">
        {demo ? (
          <Badge kind="prototype" />
        ) : (
          <Badge kind="info">
            <CreditCard aria-hidden className="size-4" /> Bilt Checkout
          </Badge>
        )}
        <h3 id="stopgap-title" className="text-lg font-bold">
          {t(`ll.stop.title.${item}`)}
        </h3>
        <p className="text-ink-2">{t(`ll.stop.body.${item}`)}</p>
      </header>

      <div className="flex items-center gap-3 rounded-[var(--radius-control)] border border-rule p-3">
        <span aria-hidden className="grid size-11 shrink-0 place-items-center rounded-full bg-lemon-soft text-ink">
          <Icon className="size-5" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="font-semibold">{t(`ll.stop.item.${item}`)}</p>
          <p className="text-sm text-ink-2">{t("ll.stop.forUnit", { unit: issue.unit })}</p>
        </div>
        <p className="tabular text-lg font-bold">{formatCents(stopgap?.amountCents ?? STOPGAP_PRICE_CENTS[item], lang)}</p>
      </div>

      {paid ? (
        <PaymentConfirmed
          animate={justPaid}
          title={t(stopgap?.simulated ? "ll.stop.received" : "ll.stop.paid")}
          amount={formatCents(stopgap?.amountCents ?? STOPGAP_PRICE_CENTS[item], lang)}
        >
          <p>{t(stopgap?.simulated ? "ll.stop.paid.simulated" : demo ? "ll.stop.paid.mock" : "ll.stop.paid.staging")}</p>
          <p className="text-sm text-ink-2">{t("ll.stop.paid.body")}</p>
        </PaymentConfirmed>
      ) : pending ? (
        <div className="space-y-3">
          <p role="status" className="rounded-[var(--radius-control)] bg-wait-tint p-3 text-ink">
            {t("ll.stop.simulate.body")}
          </p>
          <Button block size="lg" icon={<CreditCard aria-hidden className="size-5" />} loading={busy} onClick={simulate}>
            {t("ll.stop.simulate")}
          </Button>
          {hostedUrl && (
            <a
              href={hostedUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-ink underline underline-offset-4"
            >
              <ExternalLink aria-hidden className="size-4" />
              {t("ll.stop.viewStaging")}
            </a>
          )}
        </div>
      ) : (
        <Button
          block
          size="lg"
          icon={<CreditCard aria-hidden className="size-5" />}
          loading={busy}
          disabled={mode === null}
          onClick={pay}
        >
          {t(demo ? "ll.stop.payDemo" : "ll.stop.pay")}
        </Button>
      )}

      {blocked && (
        <p role="alert" className="text-alert">
          {t("ll.stop.popup")}
        </p>
      )}
      {error && (
        <p role="alert" className="text-alert">
          {error}
        </p>
      )}
      <p className="text-sm text-ink-2">{t(demo ? "ll.stop.mock" : "ll.stop.staging")}</p>
    </Card>
  );
}
