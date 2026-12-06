# Phase 04 report: frontend project initialization and engineering foundation

| Field | Value |
| --- | --- |
| Date | 2026-12-06 |
| Branch | `feature/legal-annotation-portal` (local commits; not pushed to PR #27) |
| Scope | Frontend workspace, design system implementation, routing, providers, session lifecycle, emulator-only Firebase, quality tooling and CI. No real Firebase project, no deployment. |
| Result | All quality gates pass (§5). 180 of 180 Vitest tests (131 existing, 49 new) and 5 of 5 Playwright tests. |
| Local URL | `http://127.0.0.1:5180/`, started with `npm run dev` in `qa/portal` (port 5173 was already used by another local app) |

## 1. What was built

| Area | Implementation | Spec reference |
| --- | --- | --- |
| Workspace | `qa/portal/frontend` added as the third npm workspace (with `contract` and `scripts`); one lockfile | ADR-008 |
| Build | Vite 8 (Rolldown), React 19, strict TypeScript, `@` path alias, content-hashed output in `frontend/dist` | ADR-009 |
| Design system | `tokens.css`: 69 Draftly tokens extracted programmatically from draftly-platform `b7b7591`, plus 7 derived portal tokens. `globals.css`: Tailwind v4 `@theme` with the default palette and type scale removed, Draftly type scale, radii, shadows, breakpoints, focus ring, reduced motion, print. | DESIGN_SYSTEM §3–§5, §7 |
| Fonts | IBM Plex Sans and Source Serif 4, byte-identical to the platform copies (checksums verified), with OFL licence files and a provenance README; self-hosted | DESIGN_SYSTEM §5 |
| Primitives | `Button` (platform variants, loading state), `LoadingState`, `ErrorState`. Only what Phase 04 pages use. | DESIGN_SYSTEM §6.1 |
| Layouts | `PublicLayout` (skip link, header wordmark, footer with font licences), `AccessLayout`, text `Wordmark` (no logo, D10) | DESIGN_SYSTEM §6.3, §7.4 |
| Pages | P01 landing (sign-in shown as unavailable until Phase 05), P04 not found, route error boundary | UI_UX P01, P04 |
| Routing | `createBrowserRouter` with lazy route modules and a root error boundary | ADR-011 §13.2 |
| Guards | `RequireSession`, `RequireActive`, `RequireAdmin` and `safeNextPath()`, built and tested; mounted from Phase 05 when protected pages exist | ADR-011 §13.2; ST-A1, A2, A4; P02-4 |
| Providers | TanStack Query (`staleTime: Infinity`, no focus or reconnect refetch, retries for transient errors only); `SessionProvider` (lazy-loads the Firebase adapter so the public page never needs it) | ADR-011 §13.3 |
| Session lifecycle | `lib/session/session-store.ts` (pure state machine) and `firebase-backend.ts` (adapter). Sign-out and account switch close all listeners, clear the query cache and terminate Firestore. Late callbacks from a previous account are ignored. | ADR-011 §13.5; FR-005 |
| Firebase | `lib/firebase.ts`: lazy app, Auth and Firestore; `memoryLocalCache()` (no IndexedDB data); emulator connection only. `firebase-config.ts` refuses any non-`demo-` project or non-local emulator. | ADR-011 §13.5; Phase 04 requirement 6 |
| shadcn/ui | `components.json` configured (Vite, `rsc: false`, aliases to `@/components` and `@/lib/cn`). No shadcn primitive was needed yet, so none is installed; they arrive with the first page that uses them. | DESIGN_SYSTEM §6.2 |
| Contract | `@draftly-portal/contract` is a frontend dependency; its first runtime use comes with the workspace and exports (Phases 07–08). Its source was tidied: two literal U+FEFF characters became `﻿` escapes, as in legacy `review.js`. | ADR-008 |
| Lint and format | ESLint 9 flat config (typescript-eslint, react-hooks, jsx-a11y strict), import boundaries (Firebase SDK only in `lib/`, components independent of features, no cross-feature imports). Prettier with the Tailwind plugin for the frontend. | ADR-011 §13.1 |
| CI | `.github/workflows/portal-ci.yml`: lint, format, typecheck, dependency gate, all tests against the emulators, build, Playwright, Markdown lint. Actions pinned to commit SHAs; read-only permissions; no secrets. | Phase 04 requirement 9 |
| Dependency gate | `tools/audit-gate.mjs` and `tools/audit-allowlist.json`: fails on any advisory not reviewed, or reviewed past its date | Phase 04 requirement 9 |

## 2. Folder structure (new or changed)

```text
.github/workflows/portal-ci.yml
qa/portal/
  package.json            workspaces: contract, scripts, frontend; scripts dev, build, test, lint, format, typecheck, audit:gate, e2e
  .npmrc                  ignore-scripts=true (unchanged)
  eslint.config.js  .prettierrc.json  .prettierignore
  vitest.config.ts        projects: emulator, contract, frontend, frontend-emulator
  firebase.json           Auth emulator added (port 9099)
  tools/audit-gate.mjs  tools/audit-allowlist.json
  frontend/
    package.json  tsconfig.json  vite.config.ts  playwright.config.ts  components.json  index.html
    public/favicon.svg                    portal monogram (not a draftly-platform asset)
    e2e/foundation.spec.ts
    src/
      main.tsx
      app/        app.tsx  router.tsx  query-client.ts  guards.tsx  not-found.tsx  route-error.tsx
                  session/session-provider.tsx
      assets/fonts/  ibm-plex-sans.woff2  source-serif-4.woff2  *.OFL.txt  README.md
      components/ui/      button.tsx  loading-state.tsx  error-state.tsx
      components/layout/  public-layout.tsx  access-layout.tsx  wordmark.tsx
      features/landing/   landing-page.tsx
      lib/        cn.ts  firebase.ts  firebase-config.ts  listener-registry.ts
                  session/session-store.ts  session/firebase-backend.ts
      styles/     tokens.css  globals.css
      design/     design-system.test.ts
      test/       setup.ts
```

No empty directories were created. Folders the specification names for
later phases (`hooks/`, `types/`, other `features/`) do not exist yet.

## 3. Dependency versions

All are exact pins, chosen by the rule: the latest stable version public for
at least two weeks (cut-off 2026-11-22).

| Package | Version | Role |
| --- | --- | --- |
| `react`, `react-dom` | 19.3.1 | Runtime |
| `react-router` | 7.18.6 | Runtime |
| `@tanstack/react-query` | 5.108.3 | Runtime |
| `firebase` | 13.4.0 | Runtime (same as the POC tests) |
| `lucide-react` | 1.77.0 | Runtime |
| `clsx` / `tailwind-merge` | 2.1.1 / 3.7.1 | Runtime |
| `vite` / `@vitejs/plugin-react` | 8.3.8 / 6.3.0 | Build |
| `tailwindcss` / `@tailwindcss/vite` | 4.3.5 / 4.3.5 | Build |
| `@types/react` / `@types/react-dom` | 19.3.0 / 19.3.0 | Types |
| `eslint` / `@eslint/js` | 9.39.5 / 9.39.5 | Lint (ESLint 10 is not supported by `eslint-plugin-jsx-a11y` 6.10.2) |
| `typescript-eslint` | 8.73.0 | Lint |
| `eslint-plugin-react-hooks` / `eslint-plugin-jsx-a11y` | 7.1.1 / 6.10.2 | Lint |
| `globals` | 17.14.0 | Lint |
| `prettier` / `prettier-plugin-tailwindcss` | 3.10.1 / 0.8.1 | Format |
| `vitest` / `happy-dom` | 5.1.1 / 21.0.4 | Unit and component tests |
| `@testing-library/react` / `dom` / `user-event` | 16.3.3 / 10.4.2 / 14.6.13 | Component tests |
| `@playwright/test` / `playwright-core` | 1.65.1 / 1.65.1 | End-to-end tests |
| `@axe-core/playwright` | 4.14.0 | Accessibility checks |

- **`playwright-core` override:** `@axe-core/playwright` declares
  `playwright-core >=1.0.0` and resolved to 1.65.2. That release was five
  days old, and its types clashed with 1.65.1. A root `overrides` entry pins
  1.65.1 across the tree.
- **Not added:** `class-variance-authority`, Radix packages, Zod, a form
  library, an icon set other than lucide, or a state library.
- **Playwright browser:** the Chromium headless shell was downloaded into
  the user cache (`~/.cache/ms-playwright`). Nothing was installed system-wide.

## 4. Engineering decisions made in Phase 04

| # | Decision | Reason |
| --- | --- | --- |
| E1 | The session store and its Firebase adapter live in `lib/session/`; only the React provider is in `app/` | Keeps the ADR-011 rule "only `lib/` imports Firebase" enforceable by ESLint |
| E2 | The Firebase adapter is loaded with a dynamic import | The public landing chunk is 3.3 kB and makes no Firestore request (P01-1). The Firebase chunk (about 550 kB) loads after first paint. |
| E3 | Sign-out order: close listeners, clear caches, terminate Firestore, mark signed-out, then Auth sign-out | Marking signed-out before the Auth call prevents a second reset from the Auth callback; found while writing the integration test |
| E4 | Guards are built and tested but not mounted | No protected page exists yet; mounting them on placeholder pages would be speculative UI |
| E5 | Zod schemas and the guide text move into `contract` in the phases that first use them (05 and 07), not in Phase 04 as `IMPLEMENTATION_PLAN.md` first listed | Requirement 10: no unused abstractions |
| E6 | Lint covers the whole portal; Prettier covers the frontend and config files only | Reformatting the tested POC code would add noise without changing behaviour; it can adopt Prettier when it is next edited |
| E7 | Dev server on port 5180 with `--strictPort` | 5173 was in use by an unrelated local app; a fixed port avoids silently serving the wrong app |
| E8 | Source maps are generated for builds | Useful for diagnosis; whether to publish or hide them is a Phase 09 hosting decision |

## 5. Quality gates and test results

Results after a clean `npm ci`, with `ignore-scripts=true`, on 2026-12-06:

| Gate | Command (in `qa/portal`) | Result |
| --- | --- | --- |
| Clean install without install scripts | `rm -rf node_modules … && npm ci` | Pass. The `re2` native build is absent, so no install script ran. Vite, Rolldown and Tailwind Oxide worked from their platform packages. |
| TypeScript (root and frontend) | `npm run typecheck` | Pass, 0 errors |
| ESLint | `npm run lint` | Pass, 0 problems |
| Prettier | `npm run format:check` | Pass |
| Production build | `npm run build` | Pass. Landing chunk 3.3 kB; CSS 15.3 kB (4.5 kB gzip); no Tailwind default colours in the CSS. |
| Dependency gate | `npm run audit:gate` | Pass: 28 advisories, all reviewed (§6) |
| All Vitest projects against the Firestore and Auth emulators | `npm test` | **180 of 180 passed** (18 files) |
| End to end | `npm run e2e` | **5 of 5 passed** (Chromium) |
| Dev server | `npm run dev` | Serves `http://127.0.0.1:5180/`; desktop and 390px screenshots checked; no console errors |
| Markdown lint | `markdownlint-cli2 qa/portal/docs/*.md` | Pass, apart from the pre-existing issues in `SRS.md` and `CLAUDE_PHASE_02_PROMPT.md` |

Vitest breakdown:

| Project | Tests | Result |
| --- | --- | --- |
| POC-A rules (`firebase/tests`) | 85 | All passed; worst-case rules headroom 29% (gate at least 20%); parity 0 mismatches in 1,000 |
| POC-B scripts (`scripts/test`) | 36 | All passed |
| Contract (`contract/test`) | 10 | All passed |
| Frontend unit and component | 48 | All passed |
| Frontend with the emulators | 1 | Passed |

New tests and their mapping:

| ID | Test | SRS, AC or spec |
| --- | --- | --- |
| F-U1 | Configuration refuses live projects and non-local emulators | NFR-01, NFR-02 |
| F-U2 | Listener registry disposes each listener exactly once | FR-005 |
| F-U3 | Session store: loading, signed out, live profile changes, admin claim, sign-out cleanup order, account switch, stale callback ignored | FR-003, FR-005, ST-A1–A4 |
| F-U4 | Users-document mapping, including malformed data | ST-D6 |
| F-C1 | Guards: return path, pending, suspended and missing accounts, active reviewer, admin claim, error state, safe `next` | ST-A1, A2, A4; P02-4; FR-003; FR-041 |
| F-C2 | Landing content, not-found page, error boundary shows no internal text | P01-2, P04-1, FR-001, FR-006, NFR-13 |
| U-C1 | Button: type, loading behaviour, token classes | NFR-07 |
| U-U9 | Font and licence checksums | DESIGN_SYSTEM §5 |
| U-U10 | No shadcn token classes, bare `rounded`, default palette colours or raw hex in components | DESIGN_SYSTEM §4, §6.2, §8 |
| — | 16 Draftly token values equal draftly-platform `b7b7591` | DESIGN_SYSTEM §3 |
| F-I1 | Real emulators: sign-in, pending to active live, sign-out cleanup, a fresh Firestore instance, account B never sees A | FR-005, ST-A2, P03-2 |
| F-E1–F-E5 | Landing makes no Firestore request; no serious or critical axe violations on landing and 404; skip link; 404 recovery; self-hosted fonts load and no Google Fonts requests | P01-1, NFR-07, P04-1, DESIGN_SYSTEM §5 |

## 6. Security findings

- **`npm audit`:** 20 entries, 28 advisories. These are the same six root
  causes assessed in `POC_B_REPORT.md` §5: `tar`, `grpc-js`, `glob`,
  `minimatch`, `uuid` and OpenTelemetry, all in dev and test tooling.
  - Two advisories are new since POC-B: `tar` GHSA-9239-v992-p74f and
    `glob` GHSA-c6wh-w8c3-cv3g. They are in the same packages with the same
    exposure, and were reviewed and added to the allowlist.
  - **The frontend added no new advisories.**
  - The production bundle contains no gRPC code.
- **Install scripts:** none ran (`ignore-scripts=true`). The frontend
  toolchain needs none.
- **Configuration:** the only Firebase values in the bundle are the
  emulator `demo-` project ID and a placeholder API key, which grant
  nothing. Startup refuses any non-`demo-` project.
- **Data at rest:** Firestore uses a memory-only cache. Firebase Auth keeps
  its own session token in browser storage, as any Firebase web app does,
  and sign-out clears it.
- **Assets:** no draftly-platform logo (D10 pending) and nothing from the
  scraped `landing-page/`. Only the two OFL fonts, with their licences, and
  a monogram drawn for the portal.
- **Confidential data:** none. Tests use synthetic accounts
  (`@example.test`) and synthetic documents only.
- **CI:** actions are pinned to commit SHAs, run with `contents: read`, and
  use no secrets or deployment steps.

## 7. Limitations and things not yet verified

- The CI workflow has not run on GitHub yet. It runs when the branch is
  pushed, which needs your approval. Locally, every step it runs has passed.
- Sign-in, access pages and protected routes are Phase 05. The guards are
  tested in isolation and with real emulators, not yet through real pages.
- The browser matrix is Chromium only. Firefox and WebKit are added in
  Phase 09 (U-A5).
- Firebase Auth keeps its token in IndexedDB. This is standard and cleared
  on sign-out, but it means "memory-only" applies to Firestore data, not to
  the Auth session.
- The `--color-*: initial` reset also removes Tailwind's `black`. Print
  styles use plain CSS, so this is intentional, but any future utility that
  needs pure black must be added as a token.

## 8. Recommendations for Phase 05

1. **Sign-in and pending accounts:** build P02 (pop-up with redirect
   fallback, Auth emulator), P03 (pending and suspended, live) and P11, plus
   `usersRepo.ensurePending()` with a Zod schema in `contract`. Mount the
   guards on the first protected route.
2. **Admin claim script:** add the operator `set-admin` script (emulator
   only), plus U-E1–U-E3 and U-E7 in Playwright with the Auth emulator.
3. **Shadcn primitives:** add the first shadcn components (Dialog for
   session expiry, DropdownMenu for the account menu), converted with the
   `DESIGN_SYSTEM.md` §6.2 mapping.
4. **Push and watch CI:** push this branch (with approval) and confirm the
   workflow passes on GitHub.
5. **Housekeeping:** keep the dependency gate's review date (2027-01-06),
   and re-check `firebase-tools` for `tar` 8.
