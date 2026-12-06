import { Link, Outlet } from "react-router";
import { Wordmark } from "./wordmark";

/** Layout for public pages (P01, P02). */
export function PublicLayout() {
  return (
    <div className="flex min-h-screen flex-col bg-canvas">
      <a
        href="#main"
        className="sr-only rounded-control bg-surface px-4 py-2 focus:not-sr-only focus:absolute focus:top-2 focus:left-2"
      >
        Skip to content
      </a>
      <header className="border-b border-border bg-surface" data-no-print>
        <div className="mx-auto flex h-14 max-w-[1240px] items-center px-4 sm:px-6">
          <Link to="/" aria-label="Draftly Research home" className="rounded-ui">
            <Wordmark />
          </Link>
        </div>
      </header>
      <main id="main" className="flex-1">
        <Outlet />
      </main>
      <footer className="border-t border-border bg-surface" data-no-print>
        <div className="mx-auto flex max-w-[1240px] flex-wrap gap-x-6 gap-y-2 px-4 py-4 text-compact text-muted-ink sm:px-6">
          <span>Draftly Research · Legal QA review</span>
          <span>Fonts: IBM Plex Sans and Source Serif 4, SIL Open Font License 1.1</span>
        </div>
      </footer>
    </div>
  );
}
