# Repository layout — Phase 02

Status: revised 2026-12-04 after the Phase 02 review. npm workspaces, the
shared contract package and the Firebase Emulator Suite are approved.
Production implementation is not approved yet. This document does not
override the SRS; `ARCHITECTURE.md` ADR-008 to ADR-010 hold the rationale.

## Principles

- Keep `qa/application/`, `qa/data/` and `qa/references/` intact. The new
  portal lives in `qa/portal/`.
- One consistent Draftly design system, two independently built
  applications. The portal copies design tokens and approved assets from
  draftly-platform and has no runtime dependency on it.
- No separate custom backend on Spark. If secure enforcement ever needs a
  trusted API, document it, cost it and get approval before adding
  `backend/` or switching provider.
- Create directories only when a phase needs them. Do not install tooling
  just to match this layout.
- Synthetic fixtures only in tests. Keep privileged credentials and reviewer
  data out of Git and out of public hosting assets. Never place restricted
  agent notes in the frontend bundle.

## Layout

```text
qa/portal/
  docs/                     SRS, ADRs, design, test and legal decision documents
  package.json              npm workspace root; workspaces contract, scripts (frontend in Phase 04)
  .npmrc                    ignore-scripts=true (dependency install scripts never run)
  package-lock.json
  .nvmrc                    Node 24
  firebase.json             emulators and rules now; hosting (frontend/dist) in Phase 10
  firebase/
    firestore.rules         trusted validation and access control
    firestore.indexes.json  composite indexes for the admin pages (Phase 08; unverified until Phase 10)
    tests/                  emulator rule tests with synthetic fixtures
  contract/                 POC-B: types, validation, storage conversion, export, CSV (Zod schemas in Phase 04);
                            Phase 07: review document schema and limits, guide v1, evidence helpers;
                            Phase 08: admin.ts (audit schema and IDs, pseudonym helpers, question ID parsing)
  frontend/                 Phase 04: React + TypeScript (strict) + Vite + Tailwind CSS v4
    src/
      app/                  providers, routing, route guards, AccessCleanup (Phase 08)
        admin/              AdminBackendProvider (lazy-loads the Firestore admin backend)
      styles/               tokens.css (Draftly tokens), globals.css (Tailwind, theme)
      assets/               approved brand marks and fonts with licence files
      components/ui/        primitives (shadcn/ui source, Draftly-styled)
      components/layout/    shared layouts
      components/guide/     review guide content (text from contract/src/guide.ts)
      features/             landing, auth, dashboard, annotation, history, guide, admin
        annotation/         Phase 07 workspace: queue, question, evidence panels, dialogs
          model/            ReviewEditor (autosave, conflicts, locks, submit), unsaved-text copy, no React
        admin/              Phase 08: layout, overview, reviewers, assignments, datasets, audit, exports
      lib/                  Firebase client and utilities
        firestore/          repositories (datasets, reviewer data, reviews-repo writes, admin-repo), read and write meters
        reviewer-data/      live reviewer store, queue model, reviewer own export (Phase 08)
        admin/              admin model and the AdminBackend interface (Phase 08)
      hooks/                shared hooks (useParamUpdater, Phase 09)
      types/                frontend-only types
    e2e/                    Playwright end-to-end specs (run against the emulators; Chromium, Firefox, WebKit)
    security-headers.ts     Phase 09: CSP and security headers shared by the preview server (firebase.json holds the Hosting copy)
    public/                 approved public assets only
  scripts/                  operator CLI: export, backup, restore (POC-B); admin claim (Phase 05); relink (Phase 09)
    prepare/                legacy_bundle.py: runs qa/application/build.py unchanged into another directory
    src/dataset/            dataset prepare (artifact), import and verify (Phase 06)
  tools/                    audit-gate.mjs and its reviewed advisory allowlist (Phase 04)
```

Operating guides for reviewers, admins and operators are in `docs/guides/`
(Phase 09).

CI uses `.github/workflows/portal-ci.yml` at the repository root (Phase 04).
The frontend as built in Phase 04 is described in `PHASE_04_REPORT.md` §2.

## References

- [Firebase Hosting configuration](https://firebase.google.com/docs/hosting/full-config)
- [Firebase Emulator Suite setup](https://firebase.google.com/docs/emulator-suite/install_and_configure)
- [Cloud Functions get started (Blaze requirement)](https://firebase.google.com/docs/functions/get-started)
- [Vite static deployment](https://vite.dev/guide/static-deploy.html)
- [Tailwind CSS with Vite](https://tailwindcss.com/docs/installation/using-vite)
- [shadcn/ui with Vite](https://ui.shadcn.com/docs/installation/vite)
