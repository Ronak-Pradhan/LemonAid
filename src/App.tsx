import { Link, useLocation } from "react-router";
import { StreetBackdrop } from "./components/StreetBackdrop.tsx";
import { LangSwitch, Wordmark } from "./components/ui/index.ts";
import { useT } from "./lib/i18n.tsx";
import { AppRoutes } from "./routes.tsx";

/** App shell: header with language switch, main content, footer. Owner: Swastik. */
export function App() {
  const t = useT();
  const { pathname } = useLocation();
  const street = pathname.startsWith("/report") || pathname.startsWith("/address");
  return (
    <div className="flex min-h-dvh flex-col overflow-x-clip">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-50 focus:rounded-md focus:bg-ink focus:px-4 focus:py-3 focus:text-white">
        {t("common.skip")}
      </a>
      {street && <StreetBackdrop />}
      <header className="border-b border-rule bg-sheet">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-2 sm:px-6">
          <Link to="/" className="inline-flex min-h-11 shrink-0 items-center rounded-md" aria-label="LemonAid home">
            <Wordmark />
          </Link>
          <LangSwitch />
        </div>
      </header>
      <main id="main" className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6 sm:py-10">
        <AppRoutes />
      </main>
      <footer className="border-t border-rule">
        <div className="mx-auto flex max-w-6xl flex-col gap-1 px-4 py-5 text-sm text-ink-2 sm:flex-row sm:items-center sm:justify-between sm:gap-4 sm:px-6">
          <p>{t("common.footer")}</p>
          <p className="font-semibold text-ink">{t("common.credit")}</p>
        </div>
      </footer>
    </div>
  );
}
