import type { ReactNode } from "react";
import { Link } from "react-router";
import { Wordmark } from "./wordmark";

/** Layout for access, error and not-found pages (P03, P04): a centred card, no restricted navigation. */
export function AccessLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col bg-canvas">
      <header className="px-4 py-4 sm:px-6">
        <Link to="/" aria-label="Draftly Research home" className="inline-block rounded-ui">
          <Wordmark />
        </Link>
      </header>
      <main id="main" className="flex flex-1 items-start justify-center px-4 pt-[10vh]">
        <div className="w-full max-w-xl rounded-card border border-border bg-surface p-6 sm:p-8">{children}</div>
      </main>
    </div>
  );
}
