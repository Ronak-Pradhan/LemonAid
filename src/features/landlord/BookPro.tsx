import { useEffect, useState } from "react";
import { BadgeCheck, CalendarCheck, ExternalLink, HardHat } from "lucide-react";
import { BOOK_PRO_EVENT, type BookProRequest, type Category, type PublicIssue } from "@shared/contract";
import { Badge, Button, Card } from "../../components/ui/index.ts";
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

/** Names already booked in the current attempt (from the record's events). */
function bookedThisAttempt(issue: PublicIssue): string[] {
  const since = issue.attempts.at(-1)?.startedAt ?? issue.createdAt;
  return issue.events.filter((e) => e.kind === BOOK_PRO_EVENT && e.at >= since).map((e) => e.text);
}

type Props = {
  issue: PublicIssue;
  /** POST through useIssue's act(); the socket tells every screen. */
  act: (action: string, body?: unknown) => Promise<unknown>;
};

/*
  Book a pro through Bilt (prototype). The licensed-pro list is real city data
  when T12's /api/pros answers; if it is missing the list hides and the button
  stays. Booking only logs an event on the record; it never changes the status.
*/
export function BookPro({ issue, act }: Props) {
  const { t } = useLandlordT();
  const [pros, setPros] = useState<LicensedPro[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState("");
  const trade = tradeFor(issue.category);
  const zip = zipFrom(issue.address);

  useEffect(() => {
    let alive = true;
    const q = new URLSearchParams({ trade, ...(zip ? { zip } : {}) });
    api<LicensedPro[] | { pros: LicensedPro[] }>(`/api/pros?${q}`).then(
      (res) => {
        const list = Array.isArray(res) ? res : Array.isArray(res?.pros) ? res.pros : [];
        if (alive) setPros(list.filter((p) => p.status === "ACTIVE").slice(0, 3));
      },
      () => alive && setPros([]),
    );
    return () => {
      alive = false;
    };
  }, [trade, zip]);

  const booked = bookedThisAttempt(issue);
  const isBooked = (p?: LicensedPro) => booked.some((text) => (p ? text.includes(p.name) : true));

  async function book(p?: LicensedPro) {
    setBusy(p?.license ?? "any");
    setError("");
    try {
      const body: BookProRequest = p ? { pro: { name: p.name, license: p.license } } : {};
      await act("book-pro", body);
    } catch (e) {
      setError(e instanceof Error ? e.message : "That did not go through.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <Card
      as="section"
      aria-labelledby="book-pro-title"
      className="space-y-4"
    >
      <header className="space-y-2">
        <Badge kind="prototype" />
        <h3 id="book-pro-title" className="text-lg font-bold">{t("ll.book.title")}</h3>
        <p className="text-ink-2">{t("ll.book.sub")}</p>
      </header>

      {pros && pros.length > 0 ? (
        <div className="space-y-2">
          <p className="text-sm text-ink-2">{t("ll.book.list")}</p>
          <ul className="divide-y divide-rule rounded-[var(--radius-control)] border border-rule">
            {pros.map((p) => {
              const done = isBooked(p);
              return (
                <li key={p.license} className="flex flex-wrap items-center gap-x-3 gap-y-2 p-3">
                  <HardHat aria-hidden className="mt-0.5 size-5 shrink-0 self-start text-ink-2" />
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold">{p.name}</p>
                    <p className="flex flex-wrap items-center gap-x-3 text-sm text-ink-2">
                      <span className="inline-flex items-center gap-1 text-ok">
                        <BadgeCheck aria-hidden className="size-4" /> {t("ll.book.active")}
                      </span>
                      <span className="tabular">
                        {t("ll.book.license")} {p.license}
                      </span>
                      <a
                        href={p.verifyUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex min-h-11 items-center gap-1 font-medium text-ink underline underline-offset-4"
                      >
                        {t("ll.book.verify")} <ExternalLink aria-hidden className="size-3.5" />
                      </a>
                    </p>
                  </div>
                  {done ? (
                    <span className="inline-flex min-h-11 items-center gap-1.5 font-semibold text-ok">
                      <CalendarCheck aria-hidden className="size-5" /> {t("ll.book.booked")}
                    </span>
                  ) : (
                    <Button variant="secondary" loading={busy === p.license} disabled={busy !== null} onClick={() => book(p)}>
                      {t("ll.book.cta")}
                    </Button>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      ) : (
        !isBooked() && (
          <Button
            block
            variant="secondary"
            icon={<CalendarCheck aria-hidden className="size-5" />}
            loading={busy === "any"}
            disabled={pros === null || busy !== null}
            onClick={() => book()}
          >
            {t("ll.book.ctaAny")}
          </Button>
        )
      )}

      {booked.length > 0 && (
        <p role="status" className="flex items-start gap-2 rounded-[var(--radius-control)] bg-ok-tint p-3 text-ok">
          <CalendarCheck aria-hidden className="mt-0.5 size-5 shrink-0" />
          <span>{t("ll.book.done")}</span>
        </p>
      )}
      {error && (
        <p role="alert" className="text-alert">
          {error}
        </p>
      )}
    </Card>
  );
}
