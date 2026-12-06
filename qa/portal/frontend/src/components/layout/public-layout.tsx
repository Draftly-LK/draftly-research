// Public split screen for P01 landing and P02 sign-in (UI_UX_SPECIFICATION.md 6.1): a law image
// with a navy overlay and the Draftly message on the left (about 58% on desktop), the sign-in
// panel on the right. Below 1024 px the image becomes a short banner above the panel.
import { Outlet } from "react-router";
import hero960 from "@/assets/hero-law-960.webp";
import hero1920 from "@/assets/hero-law-1920.webp";
import logoMarkWhite from "@/assets/brand-mark-white.png";

export function PublicLayout() {
  return (
    <div className="min-h-screen bg-surface lg:grid lg:grid-cols-[minmax(0,58fr)_minmax(0,42fr)]">
      <a
        href="#main"
        className="sr-only z-50 rounded-control bg-surface px-4 py-2 focus:not-sr-only focus:absolute focus:top-2 focus:left-2"
      >
        Skip to content
      </a>
      <section
        aria-label="About the research portal"
        data-surface="inverse"
        data-no-print
        className="relative isolate flex min-h-64 flex-col justify-between overflow-hidden bg-navy-950 p-6 sm:p-10 lg:sticky lg:top-0 lg:h-screen lg:p-12"
      >
        <img
          src={hero1920}
          srcSet={`${hero960} 960w, ${hero1920} 1920w`}
          sizes="(min-width: 1024px) 58vw, 100vw"
          alt=""
          aria-hidden="true"
          className="absolute inset-0 -z-20 size-full object-cover object-[30%_center]"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 -z-10 bg-linear-to-t from-navy-950 via-navy-900/80 to-navy-800/55"
        />
        <div className="flex items-center gap-4">
          <img src={logoMarkWhite} alt="" aria-hidden="true" className="size-14 object-contain sm:size-16" />
          <span className="leading-tight">
            <span className="sm:text-4xl block font-display text-3xl font-semibold text-on-dark">Draftly</span>
            <span className="mt-0.5 block text-sm font-medium tracking-wide text-on-dark-muted sm:text-base">
              Research
            </span>
          </span>
        </div>
        <div className="mt-10 max-w-xl lg:mt-0">
          <p className="sm:text-4xl lg:text-5xl font-display text-3xl leading-tight font-semibold text-balance text-on-dark">
            Building trust in legal intelligence.
          </p>
          <p className="mt-4 max-w-lg text-base text-on-dark-muted sm:text-lg">
            A dedicated research workspace for legal professionals to review statutory answers and supporting legal
            evidence.
          </p>
          <p className="mt-8 hidden text-compact text-on-dark-muted lg:block">
            Draftly Research · Legal QA review · Sri Lankan statutory questions
          </p>
        </div>
      </section>
      <div className="flex min-h-[calc(100vh-16rem)] flex-col lg:min-h-screen">
        <main id="main" className="flex flex-1 items-center justify-center px-6 py-12 sm:px-10">
          <Outlet />
        </main>
        <footer className="px-6 pb-6 text-center text-compact text-muted-ink sm:px-10" data-no-print>
          Fonts: IBM Plex Sans and Source Serif 4, SIL Open Font License 1.1
        </footer>
      </div>
    </div>
  );
}
