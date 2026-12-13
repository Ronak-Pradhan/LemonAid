import { useMemo, useState } from "react";
import { Bot, CalendarCheck, CircleCheck, CreditCard, LockKeyhole } from "lucide-react";
import type { BookProRequest, PublicIssue } from "@shared/contract";
import { Badge, Button, Sheet, cx } from "../../components/ui/index.ts";
import { intlLocale } from "../../lib/locale.ts";
import { formatUsd, parseQuote } from "./PayOnProof.tsx";
import { useLandlordT } from "./strings.ts";

/*
  Book through Bilt (prototype). Bilt partners with Thumbtack for home repairs but
  has no public booking API, so this sheet shows what the checkout could look like:
  pick a time, see an estimated price, hold the payment until the resident confirms,
  and get a receipt. The booking itself is real on the LemonAid record (the same
  "book-pro" action as before, with the pay-on-proof hold); the time slot, the
  card and the receipt code are made up. No money moves, no pro is contacted, and
  the pro gets no link: the landlord still sends the after-photo. One disclaimer
  per view: the "Prototype of a Bilt capability" badge plus the no-money line.
*/

export type CheckoutPro = { name: string; license?: string };

/** Estimated visit price per trade, in USD. Labeled "estimated" on screen. */
const ESTIMATE: Record<string, number> = { plumber: 185, electrician: 210, general: 160 };

export function estimateFor(trade: string): number {
  return ESTIMATE[trade] ?? ESTIMATE.general;
}

export type Slot = { id: string; day: 0 | 1 | 2; start: number; end: number };

/** Three visit windows from `now`: today's afternoon if it is still morning, then the next days. */
export function slotsFrom(now: Date): Slot[] {
  const all: Slot[] = [
    { id: "d0-14", day: 0, start: 14, end: 16 },
    { id: "d1-9", day: 1, start: 9, end: 11 },
    { id: "d1-13", day: 1, start: 13, end: 15 },
    { id: "d2-10", day: 2, start: 10, end: 12 },
  ];
  return all.filter((s) => s.day > 0 || now.getHours() < 12).slice(0, 3);
}

function slotLabel(s: Slot, now: Date, lang: string, t: (k: string) => string): string {
  const loc = intlLocale(lang);
  const day = new Date(now);
  day.setDate(now.getDate() + s.day);
  const dayName = s.day === 0 ? t("ck.today") : s.day === 1 ? t("ck.tomorrow") : day.toLocaleDateString(loc, { weekday: "long" });
  const at = (h: number) => {
    const d = new Date(day);
    d.setHours(h, 0, 0, 0);
    return d.toLocaleTimeString(loc, { hour: "numeric" });
  };
  return `${dayName}, ${at(s.start)} - ${at(s.end)}`;
}

type Receipt = { code: string; pro: string; when: string; amount: number; held: boolean };

type Props = {
  open: boolean;
  onClose: () => void;
  issue: PublicIssue;
  trade: string;
  /** The pro picked from the list, or null for "any licensed pro". */
  pro: CheckoutPro | null;
  act: (action: string, body?: unknown) => Promise<unknown>;
};

export function Checkout({ open, onClose, issue, trade, pro, act }: Props) {
  const { lang, t } = useLandlordT();
  const now = useMemo(() => new Date(), []);
  const slots = useMemo(() => slotsFrom(now), [now]);
  const [slot, setSlot] = useState(slots[0].id);
  const [price, setPrice] = useState(String(estimateFor(trade)));
  const [hold, setHold] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [receipt, setReceipt] = useState<Receipt | null>(null);

  const alreadyHeld = issue.payOnProof?.state === "held";
  const proName = pro?.name ?? t("ck.anyPro");
  const when = slotLabel(slots.find((s) => s.id === slot) ?? slots[0], now, lang, t);

  function close() {
    setReceipt(null);
    setError("");
    onClose();
  }

  async function confirm() {
    const amount = parseQuote(price);
    if (amount === undefined) {
      setError(t("pop.amountHelp"));
      document.getElementById("ck-price")?.focus();
      return;
    }
    const holdNow = hold && !alreadyHeld;
    setBusy(true);
    setError("");
    try {
      const body: BookProRequest = {
        ...(pro ? { pro: { name: pro.name, ...(pro.license ? { license: pro.license } : {}) } } : {}),
        ...(holdNow ? { payOnProof: { amountUsd: amount } } : {}),
      };
      await act("book-pro", body);
      const code = `LA-${issue.id.slice(0, 4).toUpperCase()}-${Date.now().toString(36).slice(-4).toUpperCase()}`;
      setReceipt({ code, pro: proName, when, amount, held: holdNow || alreadyHeld });
    } catch (e) {
      setError(e instanceof Error && e.message ? e.message : t("ll.failed"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Sheet
      open={open}
      onClose={close}
      title={receipt ? t("ck.done.title") : t("ck.title")}
      footer={
        receipt ? (
          <Button block onClick={close}>
            {t("ck.close")}
          </Button>
        ) : (
          <Button block icon={<CalendarCheck aria-hidden className="size-5" />} loading={busy} onClick={confirm}>
            {t("ck.confirm")}
          </Button>
        )
      }
    >
      {receipt ? (
        <div className="space-y-4">
          <p role="status" className="flex items-start gap-2 rounded-[var(--radius-control)] bg-ok-tint p-3 text-ok">
            <CircleCheck aria-hidden className="mt-0.5 size-5 shrink-0" />
            <span>{t("ck.done.body")}</span>
          </p>
          <section aria-labelledby="ck-receipt" className="rounded-[var(--radius-control)] border border-dashed border-rule-strong bg-paper p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 id="ck-receipt" className="font-bold">
                {t("ck.receipt")}
              </h3>
              <Badge kind="prototype" />
            </div>
            <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
              <dt className="text-ink-2">{t("ck.code")}</dt>
              <dd className="tabular font-mono font-semibold">{receipt.code}</dd>
              <dt className="text-ink-2">{t("ck.pro")}</dt>
              <dd className="break-words">{receipt.pro}</dd>
              <dt className="text-ink-2">{t("ck.r.when")}</dt>
              <dd>{receipt.when}</dd>
              <dt className="text-ink-2">{t("ck.r.price")}</dt>
              <dd className="tabular font-semibold">{formatUsd(receipt.amount, lang)}</dd>
              <dt className="text-ink-2">{t("ck.status")}</dt>
              <dd>{receipt.held ? t("ck.status.held") : t("ck.status.paid")}</dd>
            </dl>
          </section>
          <p className="text-sm text-ink-2">{t("ck.noMoney")}</p>
        </div>
      ) : (
        <div className="space-y-5">
          <div className="space-y-2">
            <Badge kind="prototype" />
            <p className="text-sm text-ink-2">
              {t("ck.note")} {t("ck.noMoney")}
            </p>
          </div>

          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
            <dt className="text-ink-2">{t("ck.job")}</dt>
            <dd className="font-semibold">{t(`cat.${issue.category}`)}</dd>
            <dt className="text-ink-2">{t("ck.pro")}</dt>
            <dd className="font-semibold break-words">{proName}</dd>
          </dl>

          <fieldset className="space-y-2">
            <legend className="mb-2 font-semibold">{t("ck.when")}</legend>
            {slots.map((s) => (
              <label
                key={s.id}
                className={cx(
                  "flex min-h-11 cursor-pointer items-center gap-3 rounded-[var(--radius-control)] border px-3 py-2",
                  slot === s.id ? "border-ink bg-lemon-soft/50" : "border-rule",
                )}
              >
                <input type="radio" name="ck-slot" value={s.id} checked={slot === s.id} onChange={() => setSlot(s.id)} className="size-5 accent-[var(--color-ink)]" />
                <span>{slotLabel(s, now, lang, t)}</span>
              </label>
            ))}
          </fieldset>

          <div className="space-y-1">
            <label htmlFor="ck-price" className="flex items-center justify-between gap-2 font-semibold">
              {t("ck.price")} <Badge kind="estimated" />
            </label>
            <input
              id="ck-price"
              inputMode="decimal"
              value={price}
              onChange={(e) => setPrice(e.target.value)}
              aria-describedby="ck-price-help"
              className="tabular min-h-11 w-full rounded-[var(--radius-control)] border border-rule-strong bg-sheet px-3 text-lg"
            />
            <p id="ck-price-help" className="text-sm text-ink-2">
              {t("ck.priceHelp")}
            </p>
          </div>

          {alreadyHeld ? (
            <p className="flex items-start gap-2 text-sm text-ink-2">
              <LockKeyhole aria-hidden className="mt-0.5 size-4 shrink-0" /> {t("pop.held")}
            </p>
          ) : (
            <label className="flex min-h-11 cursor-pointer items-start gap-3 rounded-[var(--radius-control)] border border-dashed border-ink/40 bg-lemon-soft/50 p-3">
              <input type="checkbox" checked={hold} onChange={(e) => setHold(e.target.checked)} className="mt-0.5 size-6 shrink-0 accent-[var(--color-ink)]" />
              <span>
                <span className="block font-semibold">{t("ck.hold")}</span>
                <span className="block text-sm text-ink-2">{t("ck.holdSub")}</span>
              </span>
            </label>
          )}

          <p className="flex items-center gap-2 text-ink-2">
            <CreditCard aria-hidden className="size-5 shrink-0" />
            <span>
              {t("ck.method")}: {t("ck.methodDemo")}
            </span>
          </p>

          {error && (
            <p role="alert" className="text-alert">
              {error}
            </p>
          )}
        </div>
      )}
    </Sheet>
  );
}

const AGENT_STEPS = [
  { who: "resident", tool: "file_repair", args: "{ address, unit, problem, photo_url }", what: "ck.agent.file", live: true },
  { who: "landlord", tool: "find_pros", args: '{ trade: "plumber", zip }', what: "ck.agent.find", live: false },
  { who: "landlord", tool: "book_pro", args: "{ issueId, pro, slot }", what: "ck.agent.book", live: false },
  { who: "landlord", tool: "hold_payment", args: '{ amountUsd, release: "on_confirm_or_72h" }', what: "ck.agent.hold", live: false },
  { who: "resident", tool: "confirm_fix", args: "{ issueId, still_broken: false }", what: "ck.agent.confirm", live: true },
] as const;

/** The booking as MCP tool calls: two live on LemonAid's server, three that Bilt's Member MCP could add. */
export function AgentCalls() {
  const { t } = useLandlordT();
  return (
    <details className="group rounded-[var(--radius-control)] border border-rule bg-paper">
      <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 px-3 py-2 font-semibold">
        <Bot aria-hidden className="size-5 shrink-0" /> {t("ck.agent.title")}
      </summary>
      <div className="space-y-3 border-t border-rule px-3 py-3">
        <p className="text-sm text-ink-2">{t("ck.agent.sub")}</p>
        <ol className="space-y-2">
          {AGENT_STEPS.map((s, i) => (
            <li key={s.tool} className="grid grid-cols-[1.5rem_1fr] gap-2">
              <span aria-hidden className="tabular grid size-6 place-items-center rounded-full bg-lemon-soft text-xs font-bold">
                {i + 1}
              </span>
              <div className="min-w-0">
                <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
                  <span className="text-ink-2">{t(s.who === "resident" ? "ck.agent.resident" : "ck.agent.landlord")}</span>
                  <span className={cx("rounded px-1.5 py-0.5 text-xs font-medium", s.live ? "bg-ok-tint text-ok" : "border border-dashed border-ink/40")}>
                    {t(s.live ? "ck.agent.live" : "ck.agent.bilt")}
                  </span>
                </p>
                <p dir="ltr" className="font-mono text-sm break-words">
                  <span className="font-semibold">{s.tool}</span> <span className="text-ink-2">{s.args}</span>
                </p>
                <p className="text-sm">{t(s.what)}</p>
              </div>
            </li>
          ))}
        </ol>
      </div>
    </details>
  );
}
