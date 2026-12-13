import { useCallback, useEffect, useState } from "react";
import { BadgeCheck, CalendarCheck, CalendarX, CloudOff, ExternalLink, HardHat, RotateCw } from "lucide-react";
import { BOOK_PRO_EVENT, BOOKING_CANCELLED_EVENT, type BookProRequest, type Category, type PublicIssue } from "@shared/contract";
import { Badge, Button, Card, Skeleton } from "../../components/ui/index.ts";
import { PayHold, PayOnProofOption, parseQuote } from "./PayOnProof.tsx";
import { api } from "../../lib/api.ts";
import { useLandlordT } from "./strings.ts";

/** One licensed pro from T12's GET /api/pros (NYC DOB license records). */
export type LicensedPro = { name: string; license: string; status: "ACTIVE"; verifyUrl: string };

const TRADE: Partial<Record<Category, string>> = {
  plumbing: "plumber",
  mold_leak: "plumber",
  heat_hot_water: "plumber",
  electrical: "electrician",
};

export function tradeFor(category: Category): string {
  return TRADE[category] ?? "general";
}

/** The 5-digit NYC ZIP in an address, if any. */
export function zipFrom(address: string): string | undefined {
  return /\b(1[01]\d{3})\b/.exec(address)?.[1];
}

/** Bookings since the last cancellation (any attempt), like the server's activeBookings. */
function activeBookings(issue: PublicIssue) {
  const lastCancel = issue.events.findLastIndex((e) => e.kind === BOOKING_CANCELLED_EVENT);
  return issue.events.slice(lastCancel + 1).filter((e) => e.kind === BOOK_PRO_EVENT);
}

/** Names already booked in the current attempt (from the record's events). */
function bookedThisAttempt(issue: PublicIssue): string[] {
  const since = issue.attempts.at(-1)?.startedAt ?? issue.createdAt;
  return activeBookings(issue).filter((e) => e.at >= since).map((e) => e.text);
}

type Props = {
  issue: PublicIssue;
  /** POST through useIssue's act(); the socket tells every screen. */
  act: (action: string, body?: unknown) => Promise<unknown>;
};

type ProList = { state: "loading" } | { state: "error" } | { state: "ready"; pros: LicensedPro[] };

/** Licensed pros near the building. DOB takes a few seconds, so the screen shows rows while it waits. */
function useLicensedPros(trade: string, zip: string | undefined) {
  const [list, setList] = useState<ProList>(zip ? { state: "loading" } : { state: "ready", pros: [] });
  const [round, setRound] = useState(0);

  useEffect(() => {
    if (!zip) return;
    let alive = true;
    api<LicensedPro[] | { pros: LicensedPro[] }>(`/api/pros?${new URLSearchParams({ trade, zip })}`).then(
      (res) => {
        const all = Array.isArray(res) ? res : Array.isArray(res?.pros) ? res.pros : [];
        if (alive) setList({ state: "ready", pros: all.filter((p) => p.status === "ACTIVE").slice(0, 3) });
      },
      () => alive && setList({ state: "error" }),
    );
    return () => {
      alive = false;
    };
  }, [trade, zip, round]);

  const retry = useCallback(() => {
    setList({ state: "loading" });
    setRound((n) => n + 1);
  }, []);
  return { list, retry };
}

/*
  Book a pro through Bilt (prototype). The licensed-pro list is real city data
  from /api/pros. If the city does not answer, the card says so and offers a
  retry; booking any pro still works. Booking only logs an event on the record;
  it never changes the status.
*/
export function BookPro({ issue, act }: Props) {
  const { t } = useLandlordT();
  const zip = zipFrom(issue.address);
  const { list, retry } = useLicensedPros(tradeFor(issue.category), zip);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState("");
  // Pay on proof (P4): offered until a payment is held; the quote goes with the booking.
  const [hold, setHold] = useState(false);
  const [quote, setQuote] = useState("");
  const [quoteError, setQuoteError] = useState("");
  const held = issue.payOnProof?.state === "held";
  const canCancel = activeBookings(issue).length > 0;

  const booked = bookedThisAttempt(issue);
  const isBooked = (p?: LicensedPro) => booked.some((text) => (p ? text.includes(p.name) : true));
  const pros = list.state === "ready" ? list.pros : [];

  async function book(p?: LicensedPro) {
    const amountUsd = hold && !held ? parseQuote(quote) : undefined;
    if (hold && !held && amountUsd === undefined) {
      setQuoteError(t("pop.amountHelp"));
      document.getElementById("pop-amount")?.focus();
      return;
    }
    setQuoteError("");
    setBusy(p?.license ?? "any");
    setError("");
    try {
      const body: BookProRequest = {
        ...(p ? { pro: { name: p.name, license: p.license } } : {}),
        ...(amountUsd !== undefined ? { payOnProof: { amountUsd } } : {}),
      };
      await act("book-pro", body);
      setHold(false);
      setQuote("");
    } catch (e) {
      setError(e instanceof Error && e.message ? e.message : t("ll.failed"));
    } finally {
      setBusy(null);
    }
  }

  async function cancel() {
    setBusy("cancel");
    setError("");
    try {
      await act("cancel-booking");
    } catch (e) {
      setError(e instanceof Error && e.message ? e.message : t("ll.failed"));
    } finally {
      setBusy(null);
    }
  }

  return (
    <Card as="section" aria-labelledby="book-pro-title" className="space-y-4">
      <header className="space-y-2">
        <Badge kind="prototype" />
        <h3 id="book-pro-title" className="text-lg font-bold">
          {t("ll.book.title")}
        </h3>
        <p className="text-ink-2">{t("ll.book.sub")}</p>
      </header>

      {issue.payOnProof && issue.payOnProof.state !== "voided" ? (
        <PayHold hold={issue.payOnProof} />
      ) : (
        <PayOnProofOption
          checked={hold}
          onCheck={(v) => {
            setHold(v);
            setQuoteError("");
          }}
          quote={quote}
          onQuote={setQuote}
          error={quoteError}
          voided={issue.payOnProof?.state === "voided"}
        />
      )}

      {list.state === "loading" && (
        <div className="space-y-2" role="status" aria-label={t("ll.book.loading")}>
          <p className="text-sm text-ink-2">{t("ll.book.list")}</p>
          <ul aria-hidden className="divide-y divide-rule rounded-[var(--radius-control)] border border-rule">
            {[0, 1, 2].map((i) => (
              <li key={i} className="flex gap-3 p-3">
                <Skeleton className="size-5 shrink-0 rounded-full" />
                <div className="flex-1 space-y-2">
                  <Skeleton className={i === 1 ? "h-5 w-1/2" : "h-5 w-3/4"} />
                  <Skeleton className="h-4 w-2/5" />
                  <div className="flex items-center justify-between pt-1">
                    <Skeleton className="h-4 w-24" />
                    <Skeleton className="h-11 w-24 rounded-[var(--radius-control)]" />
                  </div>
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}

      {list.state === "error" && (
        <div role="alert" className="flex items-start gap-3 rounded-[var(--radius-control)] bg-paper p-3">
          <CloudOff aria-hidden className="mt-0.5 size-5 shrink-0 text-ink-2" />
          <div className="min-w-0 flex-1 space-y-2">
            <p>{t("ll.book.error")}</p>
            <Button variant="secondary" icon={<RotateCw aria-hidden className="size-5" />} onClick={retry}>
              {t("ll.retry")}
            </Button>
          </div>
        </div>
      )}

      {list.state === "ready" && pros.length > 0 && (
        <div className="space-y-2">
          <p className="text-sm text-ink-2">{t("ll.book.list")}</p>
          <ul className="divide-y divide-rule rounded-[var(--radius-control)] border border-rule">
            {pros.map((p) => {
              const done = isBooked(p);
              return (
                <li key={p.license} className="flex gap-3 p-3">
                  <HardHat aria-hidden className="mt-0.5 size-5 shrink-0 text-ink-2" />
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold break-words">{p.name}</p>
                    <p className="flex flex-wrap items-center gap-x-3 text-sm text-ink-2">
                      <span className="inline-flex items-center gap-1 text-ok">
                        <BadgeCheck aria-hidden className="size-4" /> {t("ll.book.active")}
                      </span>
                      <span className="tabular">
                        {t("ll.book.license")} {p.license}
                      </span>
                    </p>
                    <div className="mt-1 flex flex-wrap items-center justify-between gap-2">
                      <a
                        href={p.verifyUrl}
                        target="_blank"
                        rel="noreferrer"
                        aria-label={`${t("ll.book.verify")}: ${p.name} (${t("ll.newTab")})`}
                        className="inline-flex min-h-11 items-center gap-1 text-sm font-medium text-ink underline underline-offset-4"
                      >
                        {t("ll.book.verify")} <ExternalLink aria-hidden className="size-3.5" />
                      </a>
                      {done ? (
                        <span className="inline-flex min-h-11 items-center gap-1.5 font-semibold text-ok">
                          <CalendarCheck aria-hidden className="size-5" /> {t("ll.book.booked")}
                        </span>
                      ) : (
                        <Button variant="secondary" loading={busy === p.license} disabled={busy !== null} onClick={() => book(p)}>
                          {t("ll.book.cta")}
                        </Button>
                      )}
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {list.state === "ready" && pros.length === 0 && zip && <p className="text-ink-2">{t("ll.book.empty", { zip })}</p>}

      {list.state !== "loading" && pros.length === 0 && !isBooked() && (
        <Button block variant="secondary" icon={<CalendarCheck aria-hidden className="size-5" />} loading={busy === "any"} disabled={busy !== null} onClick={() => book()}>
          {t("ll.book.ctaAny")}
        </Button>
      )}

      {booked.length > 0 && (
        <p role="status" className="flex items-start gap-2 rounded-[var(--radius-control)] bg-ok-tint p-3 text-ok">
          <CalendarCheck aria-hidden className="mt-0.5 size-5 shrink-0" />
          <span>{t("ll.book.done")}</span>
        </p>
      )}
      {canCancel && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <Button variant="secondary" icon={<CalendarX aria-hidden className="size-5" />} loading={busy === "cancel"} disabled={busy !== null} onClick={cancel}>
            {t("pop.cancel")}
          </Button>
          {held && <span className="text-sm text-ink-2">{t("pop.cancelHint")}</span>}
        </div>
      )}
      {error && (
        <p role="alert" className="text-alert">
          {error}
        </p>
      )}
    </Card>
  );
}
