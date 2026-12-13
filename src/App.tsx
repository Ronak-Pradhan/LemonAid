import { Link, useLocation, useSearchParams } from "react-router";
import { STREET_STYLES, StreetBackdrop, type StreetStyle } from "./components/StreetBackdrop.tsx";
import { LangSwitch, Wordmark } from "./components/ui/index.ts";
import { useT } from "./lib/i18n.tsx";
import { AppRoutes } from "./routes.tsx";

/** App shell: header with language switch, main content, footer. Owner: Swastik. */
export function App() {
  const t = useT();
  const { pathname } = useLocation();
  const [params] = useSearchParams();
  const street = pathname.startsWith("/report") || pathname.startsWith("/address");
  const bg = params.get("bg") as StreetStyle | null;
  return (
    <div className="flex min-h-dvh flex-col overflow-x-clip">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-50 focus:rounded-md focus:bg-ink focus:px-4 focus:py-3 focus:text-white">
        {t("common.skip")}
      </a>
      {street && <StreetBackdrop style={bg && STREET_STYLES.includes(bg) ? bg : "tiles"} />}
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
      <footer className="border-t border-rule pb-8">
        <p className="mx-auto max-w-6xl px-4 py-5 text-sm text-ink-2 sm:px-6">{t("common.footer")}</p>
      </footer>
    </div>
  );
}
