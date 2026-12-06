# Legal QA review portal: architecture decision record

| Field | Value |
| --- | --- |
| Status | Phase 02 approved as the development baseline (2026-12-06). ADR-001 to ADR-010 conditionally approved; ADR-011 and ADR-012 proposed in Phase 03. Production release not approved. |
| Date | 2026-12-04 (revised after POC-A) |
| Baseline | `SRS.md` v0.1, `REPOSITORY_LAYOUT.md` |
| Related | `DATABASE_DESIGN.md`, `SECURITY.md`, `TEST_PLAN.md`, `IMPLEMENTATION_PLAN.md`, `LEGAL_OPEN_QUESTIONS.md`, `POC_A_REPORT.md` |

POC-A (rules, access, validation, submission, limits) and POC-B (export
fidelity, encrypted backup, verified restore) pass together: 131 of 131
tests on the emulator. Import (FR-044) is Phase 06 work. Emulator results
are strong evidence, not proof of production behaviour; see risk R10.

## 1. Context

The legacy workspace in `qa/application/` is a static bundle served from
loopback. Reviewer identity is a typed string, drafts live in browser
`localStorage`, submission is a client timestamp, and the generated
`questions.json` carries the agent labels, rationale, verifier notes and
blocker text to every browser before review. The portal must keep the
reviewer-facing behaviour and the v1 annotation contract (SRS §5) while
adding trusted identity, central persistence, immutable submissions and
blinding (FR-002 to FR-004, FR-025, FR-032 to FR-037).

Facts verified in the repository on 2026-12-04:

- `build.py` rebuilt into a scratch directory is byte-identical to the local
  `qa/application/dist/`. All SRS §2.1 inventory figures match: 144
  questions, 92 matters, 112 instruments, 4,557 sections, 1,587 citation
  entries, a maximum of 28 citations, 1,734 claims, corpus fingerprint
  `f119236b…ce9d30` and draft version `46b358e1…b2a281`.
- `qa/application/dist/` is git-ignored. The source files that carry agent
  assessments are tracked: `qa/data/qa/proposed-gold.jsonl` and 208 files
  under `data/evaluvation/statutory-qa-v1/`.
- The GitHub repository `Draftly-LK/draftly-research` is public.
- The largest instrument file is 704,700 bytes, under Firestore's 1 MiB
  document limit. The median instrument file is 8,752 bytes. A question
  cites provisions from at most 14 instruments, 2.85 on average.

## 2. Decision summary

| ADR | Decision | Status | Main SRS drivers |
| --- | --- | --- | --- |
| 001 | Firebase Spark: legacy Firebase Authentication with Google, Cloud Firestore Standard and Firebase Hosting. Supabase Free is the fallback. | Approved (conditional on production verification, R10); Supabase kept as documented fallback only | NFR-01, NFR-02, FR-032, §8 |
| 002 | No custom backend. Privileged operations run as operator scripts using the Admin SDK. | Conditionally approved; operator scripts built in POC-B | §3, FR-044, FR-046, NFR-10 |
| 003 | Trusted validation of VAL-01 to VAL-06 in Firestore rules, using a loop-free formulation. The UI shares one TypeScript contract, and parity tests use legacy `review.js` as the oracle. | Conditionally approved; verified in emulator; contract package built | FR-032, NFR-09 |
| 004 | Agent notes stored in a separate collection with every client read denied. The public-repository limitation is documented. | Conditionally approved; verified in emulator | FR-025, FR-037, LQ-06, LQ-09 |
| 005 | Statute corpus served as versioned static files from Hosting. Questions stay behind authentication. | Conditionally approved; D1 needs publication rights and privacy confirmed | FR-021, NFR-05, NFR-11 |
| 006 | Approval and suspension in a `users` document; the admin role as a custom claim set by an operator. | Conditionally approved; rules verified in emulator | FR-003, FR-004 |
| 007 | Encrypted, hash-verified full-database backup and verified restore through Admin SDK operator scripts; no paid services. | Conditionally approved; POC-B passed (T13) | NFR-10 |
| 008 | Repository layout under `qa/portal/` with npm workspaces and a shared `contract` package. | Approved; `contract` and `scripts` workspaces created in POC-B | NFR-09 |
| 009 | Frontend: React with strict TypeScript, Vite, Tailwind CSS v4, shadcn/ui primitives, lucide-react and React Router. Zod, TanStack Query and React Hook Form are added only where they solve a stated need. | Conditionally approved; implementation not started (Phase 04) | FR-015, NFR-07, NFR-09 |
| 010 | Reuse the draftly-platform design language (tokens, fonts, brand marks, component conventions) as copied, versioned assets. No runtime dependency on draftly-platform. | Conditionally approved for authorized assets; D10 (logos) pending owner approval; `DESIGN_SYSTEM.md` due in Phase 03 | FR-015, NFR-07, NFR-09 |
| 011 | Frontend application architecture: route guards, live listeners plus immutable query cache, repository layer, memory-only Firestore cache, autosave and conflict model | Proposed (Phase 03) | FR-005, FR-010–FR-038, NFR-04, NFR-06, NFR-11 |
| 012 | Operations: production backup consistency, authentication recovery, controlled cloud verification gate | Proposed (Phase 03) | NFR-10, FR-002, FR-004, R10, R13, R14 |

## 3. ADR-001: hosting and data platform

### Options compared

The sources below are official provider pages fetched on 2026-12-04. Some
of those pages contradict each other; the conflicts are listed after the
table.

| Concern | Firebase Spark | Supabase Free | Neon Free |
| --- | --- | --- | --- |
| Database quota | Firestore Standard: 1 GiB stored, 50,000 reads, 20,000 writes and 20,000 deletes per day, 10 GiB egress per month. One free database per project. | 500 MB per project, 2 active projects, 5 GB uncached egress | 1 GB per project, 100 CU-hours per project per month |
| Trusted validation | Security Rules: no loops or recursion, 10 `get()`/`exists()` calls per single-document request (20 per batch), 1,000 expressions per request | Postgres CHECK constraints, RLS and SQL functions; can iterate over every element | Postgres, but needs a separately hosted API or the Data API plus auth wiring |
| Auth | Google sign-in. Upgrading to Identity Platform caps Spark at 3,000 daily active users and is not needed. | 50,000 MAU, Google OAuth included | Managed Better Auth, 60,000 MAU. Google OAuth on Free is unverified. |
| Availability | When a quota is exhausted, the plans page says the product shuts off "for the remainder of that month". The Firestore pricing page says quotas reset daily. | Paused after 7 days of low activity. Resume from the dashboard within 1 year. | Compute scales to zero after 5 minutes. This cannot be disabled. |
| Backup | Export/import, scheduled backups and PITR all need billing | No daily backups or PITR on Free. Use `supabase db dump`. | 6-hour restore window |
| Static hosting | Included: 10 GB storage. Transfer is listed as 360 MB/day on the pricing page and 10 GB/month on the quotas page. | Not included; needs a separate host | Not included |
| Custom server code | Cloud Functions and App Hosting need Blaze | Edge Functions included | Needs a separate host |

Sources: firebase.google.com/pricing,
firebase.google.com/docs/firestore/pricing,
firebase.google.com/docs/firestore/quotas,
firebase.google.com/docs/projects/billing/firebase-pricing-plans,
firebase.google.com/docs/auth,
firebase.google.com/docs/firestore/manage-data/export-import,
firebase.google.com/docs/hosting/usage-quotas-pricing,
supabase.com/pricing,
supabase.com/docs/guides/platform/free-project-pausing,
neon.com/pricing.

Not verified: whether Spark allows a custom domain, whether Spark restricts
the Firestore region, and the maximum number of writes per batch.

### Decision

Use Firebase Spark with legacy Firebase Authentication (do not upgrade to
Identity Platform), Cloud Firestore Standard, and Firebase Hosting.

Reasons:

- It is the only option that provides authentication, database and static
  hosting together with no billing account and no inactivity pause.
- A pilot with gaps of more than a week between review sessions is
  realistic. Supabase's pause would then lock lawyers out until an operator
  resumes the project.
- The main weakness, rule expressiveness, is testable before any cloud
  resource exists, because the Emulator Suite runs with a `demo-` project ID
  and no account.

### Gate and fallback

Firebase is selected only if the POC shows all of the following:

1. VAL-01 to VAL-06, the structural checks and immutable submission are
   enforced with no per-index unrolling.
2. Rule evaluation stays within limits at 56 citations, twice the observed
   maximum.
3. All tests in `TEST_PLAN.md` §3 pass.

If any of these fails, the fallback is Supabase Free: Postgres with RLS and
a `submit_review` SQL function, the same fixtures and parity tests, static
hosting on Firebase Hosting Spark, and a weekly keep-alive procedure owned
by a named operator. The pause risk must be recorded and accepted by the
research lead before that switch. Paid services are not an option without
explicit approval (NFR-01).

### Consequences

- The quota reset behaviour must be confirmed before the pilot (risk R1).
  Until it is, treat exhaustion as an outage for the rest of the month.
- The Firestore region cannot be changed after creation, so the region and
  project owner must be decided before Phase 10 (D6, LQ-08, OQ-02).
- Every rule `get()` is billed as a read even when the request is denied.
  The quota model in §15 includes these reads.

## 4. ADR-002: no custom backend

Cloud Functions require Blaze, so on Spark the trusted boundary is
Firestore Security Rules for every browser request, plus Node scripts using
the Admin SDK, run by an operator, for privileged work:

- dataset import and verification (FR-044, FR-045)
- research export (FR-042, FR-043)
- backup and restore (NFR-10)
- setting the admin custom claim (FR-004)

The Admin SDK bypasses rules, so these scripts never ship to the browser.
They need operator credentials that stay out of Git (`SECURITY.md` §6).

Approvals, assignment changes and the progress view run in the browser
under rules, with an audit record written in the same batch (FR-040,
FR-041, FR-046). If the POC cannot enforce admin writes safely, the SRS §3
allowance applies: those actions move to the operator CLI and the progress
interface stays in the browser.

A `backend/` directory is not created. Revisit this only if a requirement
cannot be met by rules plus operator scripts, and record the cost first.

## 5. ADR-003: trusted validation without loops

Rules cannot iterate, so per-citation checks are written as set algebra
over map keys, plus one regular expression over joined values. The
following representation invariants make that possible (details in
`DATABASE_DESIGN.md` §4):

1. Suggestions are split into two maps. `suggestions` holds only non-blank
   text; `blankSuggestions` keeps empty or whitespace-only text verbatim,
   so the legacy v1 JSON export can be reproduced (D4). Rules check both
   maps on every write, and the keys may not overlap. VAL-02 then reduces
   to `nonBlank(note) || suggestions.size() > 0`.
2. VAL-04 becomes:
   - for `Approve`, `labels.keys().hasAll(citationIds)`
   - otherwise, `citationIds.toSet().difference(labels.keys().toSet()).difference(suggestions.keys().toSet()).size() == 0`
3. Missing authorities are stored as `missingOrder` (list), `missingReasons`
   (map) and `missingCitations` (map), so the VAL-05 check over reason
   values can join them.
4. "Every value is non-blank" is checked by joining the values between
   delimiter characters that values may not contain, then testing one RE2
   pattern for an empty or whitespace-only slot. An empty list
   short-circuits to true.
5. "Whitespace" uses an explicit Unicode class equal to the set JavaScript
   `String.prototype.trim()` removes. RE2 `\s` is ASCII-only, so a note made
   only of U+00A0 would wrongly pass with `\s`.

6. Element types are checked by a `join` and `split` round trip compared
   with the original list. Rules `List.join` silently converts ints,
   floats, booleans and nulls to strings, so a join on its own does not
   prove that every value is a string. The round trip is type-strict;
   this was verified in the emulator.

Evidence, in order of strength:

1. **Emulator (POC-A).** 85 of 85 tests passed against the real rules
   engine in the Firestore emulator. The parity run sent 1,000 seeded
   fixtures (0 to 56 citations) through legacy `review.js` and real
   Firestore writes: 182 valid, 818 invalid, 0 disagreements. Rules
   `String.size()` counts UTF-16 code units, the same unit as JavaScript
   `.length`.
2. **Logic model.** A Python model of the same formulation found 0
   disagreements in 300,000 randomized cases before the POC.

Cost against limits: the emulator enforces the 1,000-expression limit (a
calibration rule is denied once the limit is passed). Rule cost does not
grow with the citation count. The most expensive request (submit on the
update path with 56 suggestions and 20 missing entries) leaves 29% of the
budget unused; a maximum-size draft save leaves 42%. Lookups counted from
the rules: a review write uses at most 3 per document and 5 per batch; an
admin assignment uses 5 per document and at most 8 per batch, against
limits of 10 and 20. The emulator enforces those limits (an 11-lookup
probe was denied), and every allowed-path test passed under them. Details
are in `POC_A_REPORT.md` §4.

Intentional divergences from legacy, which the SRS permits as structural
safeguards:

- Enum values are enforced for verdicts, `statutesOnly` and labels.
  Legacy accepted any non-empty verdict, although its UI cannot produce
  one.
- Label and suggestion keys must be valid citation IDs or IRAC keys.
- Size limits apply (D2).
- Text may not contain U+001E or U+001F. These are invisible
  control characters used as delimiters, and nothing in the legacy UI
  produces them.

The client validator lives in the shared `contract` package. The parity
tests run the same fixtures through legacy `qa/application/review.js`
(imported read-only), the contract package and the emulator rules
(NFR-09).

## 6. ADR-004: blinding and the public repository

The agent label, rationale, verifier note, question blocker and research
status go into `datasets/{v}/agentNotes/{questionId}`. No client role can
read that collection in the MVP (FR-025, FR-037 default deny until LQ-06 is
decided). The legacy post-submission "Research agent notes" panel is
therefore absent at pilot start. That is a visible change for anyone who
used the prototype.

The portal reduces exposure but cannot make the review blind. The same
assessments are tracked in the public repository:

- `qa/data/qa/proposed-gold.jsonl`, which holds provision roles,
  `block_reason`, `research_status` and `verified_pass`
- `data/evaluvation/statutory-qa-v1/annotations/matters/*/legal-map.json`,
  which holds `why_relevant` and `verifier_note`

A reviewer who looks can find them. This is recorded as a research
limitation (LQ-09 in `LEGAL_OPEN_QUESTIONS.md`), with options for the
research lead. The portal must never claim full blinding (FR-025, §6).

## 7. ADR-005: statute corpus delivery

Status: D1 is approved only once the research lead confirms publication
rights and privacy requirements for the corpus files. Until then, the
Firestore fallback at the end of this section is the default. Phase 06
built the fallback behind `CorpusSource` (`lib/corpus/`); see
`DATABASE_DESIGN.md` §3.4A.

Proposal (decision D1): publish the per-instrument corpus files (the
current `acts/*.json` shape) as static Hosting assets under a versioned
path such as `/corpus/{datasetVersion}/acts/{actId}.json`, with long-lived
cache headers.

Reasons:

- The files contain enacted statute text, editions, amendment events and
  source URLs. That is public law and is already public in `qa/data/corpus/`.
- They contain nothing question-specific and no agent assessment.
- This keeps evidence navigation free of Firestore reads (NFR-05, NFR-11).
- It keeps the legacy loading and highlighting behaviour (FR-021 to
  FR-024).

Transfer estimate: 10 reviewers × 15 questions × 2.85 instruments × about
140 KB compressed for a large file comes to roughly 60 MB a day in a worst
case without caching. That is under the more restrictive 360 MB/day
figure. This is an estimate; NFR-11 requires measurement during the pilot.

Questions, IRAC drafts, claims and citation lists are served only from
Firestore to active reviewers holding an active assignment (FR-001, FR-003,
FR-010).

Fallback if D1 is rejected: section documents in Firestore at
`datasets/{v}/sections/{sectionId}` plus one table-of-contents document per
instrument. That costs about 4,700 import writes and one read per section
viewed.

## 8. ADR-006: identity, approval and roles

- **Accounts.** Google sign-in through legacy Firebase Authentication. The
  identity key is the Firebase UID. Reviewers have no editable identity
  field (FR-002).
- **Approval and suspension.** A signed-in user may create only their own
  `users/{uid}` document, with `status: 'pending'` and their token email.
  Only an admin, inside an audited batch, or an operator can change
  `status` or assign the pseudonymous `reviewerId` (FR-003, FR-004). Rules
  read this document on each protected request, so suspension takes effect
  on the next request (FR-004) instead of waiting for a token refresh.
- **Admin role.** Admin rights need two things, both set only by the
  operator script: the `admin: true` custom claim and `adminRole: true` on
  the user's `active` document. A browser can set neither. Removing the
  field ends admin access on the next request (option B, adopted in
  Phase 07); the claim alone, such as a stale token, grants nothing.
- **Not used:**
  - Identity Platform (DAU cap, no benefit).
  - Blocking functions (need Blaze). Unapproved sign-ups are allowed but
    see nothing.
  - App Check: optional. reCAPTCHA Enterprise is free up to 10,000
    assessments a month. Decide in Phase 09.
- **As built in Phase 05:**
  - **Session persistence.** `browserSessionPersistence`: a sign-in lasts
    until its tab or window closes.
  - **Claim refresh.** The client listens with `onIdTokenChanged` and forces
    a token refresh on window focus (at most once a minute) and on every
    status change.
  - **Revoking admin rights (Phase 05).** `draftly-portal-ops admin revoke`
    removed the claim and revoked refresh tokens; an already-issued token
    kept admin access until refreshed (T15). Superseded by option B below.
  - **Emulator limitation.** The Auth emulator does not enforce
    refresh-token revocation (ADR-012 §14.3).
  - **Immediate revocation options (Phase 06 investigation).** Compared in
    `PHASE_06_REPORT.md` §8.
- **As built in Phase 07 (option B, approved subject to regression
  testing):**
  - **Rule.** `isAdmin()` = `isActive()` and the claim and
    `get(users/{uid}).data.adminRole == true`. The document is the one
    `isActive()` already reads, so Firebase bills it once per request; the
    emulator cannot show billing, so this is to be confirmed on the
    controlled project.
  - **Grant.** Claim first, then a transaction that re-checks the account is
    active and writes the field and an audit event. If the transaction
    fails, the claim is rolled back and the command fails with
    `GRANT_INCOMPLETE`.
  - **Revoke.** Field removal and audit in one batch first (this alone
    ends access), then claim removal, then refresh-token revocation. Every
    step is attempted; any failure ends with `REVOKE_INCOMPLETE` and a
    message stating whether access has already ended at the database.
  - **Client.** The UI shows admin pages only when both are present
    (`hasAdminRights`); the rules remain the control.
  - **Tests.** T18 (`firebase/tests/admin-role.test.ts`), the stale-token
    and partial-failure cases in `scripts/test/accounts.test.ts`, guard
    tests and F-E25. Headroom re-measured: see `PHASE_07_REPORT.md`.

## 9. ADR-007: backup and recovery on Spark

Managed export, scheduled backups and PITR need billing, so backup and
restore are operator scripts (`qa/portal/scripts/`) using the Admin SDK.
Built and tested in POC-B (`POC_B_REPORT.md`).

Backup (`draftly-portal-ops backup`):

- Reads every document in every collection, including datasets, questions
  and agent notes. A restore must not depend on re-running the import.
  Operator bookkeeping (`_restore`) is excluded.
- Encodes values with their Firestore types (int via `useBigInt`, double,
  timestamp to the nanosecond, bytes, geo point, reference, nested maps and
  arrays) in canonical JSON, and hashes each document (SHA-256 of path and
  data).
- Writes a manifest: format and data-model versions, backup ID, project,
  per-collection counts, total, a set hash over all document hashes, and
  any relationship problems found.
- gzip, then AES-256-GCM with a 32-byte team key. The file header is bound
  as authenticated data. The file is `0600` and is refused inside any Git
  work tree.

Restore (`draftly-portal-ops restore`):

1. Decrypts and validates everything before writing anything: magic, file
   version, key ID, GCM authentication, format and data-model versions,
   paths, duplicates, per-document hashes, counts, set hash, project ID and
   relationships.
2. Writes only into an empty database. A `_restore/{backupId}` marker
   records progress, so an interrupted restore resumes and a different
   restore cannot start over it.
3. Reads everything back and compares exact paths and hashes before marking
   the restore complete.

Limits and consequences:

- Firebase Auth accounts are not in Firestore and are not backed up.
  Google-provider UIDs are per project, so the scripts refuse a restore
  into another project (R14).
- The integrity checks are only as strong as the key's secrecy. Whoever
  holds the key can forge a consistent backup (R13).
- A double that happens to be integral cannot be written back as a double
  by the Admin SDK. The web SDKs never produce one, and restore
  verification would fail loudly rather than change a type.

Cost: one read per document backed up (about 300 for the current dataset
plus about 3,000 for a 10-reviewer pilot). Restore costs one write per
document. Both fit in the daily quota. The RPO of 24 hours and RTO of one
working day remain targets for team approval.

## 10. ADR-008: repository layout

Approved after the Phase 02 review. The `REPOSITORY_LAYOUT.md` candidate is
kept, with three changes:

1. **Workspaces.** `qa/portal/package.json` is the workspace root, so the
   rules tests, frontend, scripts and shared contract use one lockfile and
   one toolchain. POC-B added the `contract` and `scripts` workspaces;
   `frontend` joins in Phase 04.
2. **Shared contract.** A `contract/` workspace holds the TypeScript
   review types, Zod schemas, `validation()`, the v1 export and `toCsv()`.
   The frontend, rules parity tests and export script import it, so there
   are never three copies of the authoritative rules (NFR-09).
3. **Pinned Firebase CLI.** `firebase-tools` is a pinned dev dependency
   run with `npx`, not a global install.

```text
qa/portal/
  docs/                     specifications and ADRs
  package.json              workspace root; workspaces: contract, scripts (frontend in Phase 04)
  package-lock.json
  .nvmrc                    24
  tsconfig.json             POC-A test typecheck
  vitest.config.ts          POC-A rules tests (one emulator, files run serially)
  firebase.json             emulators and rules only; hosting added in Phase 10
  firebase/
    firestore.rules         POC-A
    firestore.indexes.json  Phase 05, when a composite index is needed
    tests/                  POC-A: access, validation, parity, submission, limits, headroom
  contract/                 POC-B: types, validation(), storage conversion, v1/v2 export, toCsv()
  frontend/                 Phase 04 (structure in ADR-009)
  scripts/                  POC-B: export, backup, restore CLI (emulator only); import and set-admin in Phase 06
  tests/                    Phase 09: Playwright end-to-end
  reports/raw/              local test evidence (git-ignored)
```

The rest of the layout is unchanged:

- `qa/application/`, `qa/data/` and `qa/references/` are not modified.
  The import script reads `build.py` output, and the parity tests import
  `review.js` read-only.
- CI goes in the repository-root `.github/workflows/`, which does not exist
  yet. It is added in Phase 04 after approval.

POC-A creates no `.firebaserc`, and every command passes
`--project demo-draftly-portal`, so no real project can be targeted.
Directories appear only in the phase that needs them.

## 11. ADR-009: frontend stack

Status: conditionally approved; refined by ADR-011 in Phase 03. No frontend code is written until the Phase 03 specifications are approved. Versions are chosen in
Phase 04, pinned exactly, and must have been public for at least two weeks.

| Concern | Choice | Reason, and condition for optional items |
| --- | --- | --- |
| UI runtime | React 19 | Same major version as draftly-platform (19.1.1) |
| Language | TypeScript, `strict` plus `noUncheckedIndexedAccess` | NFR-09 |
| Build | Vite, static output to Firebase Hosting | Spark serves static files only. draftly-platform uses the Next.js App Router with server components, which needs a server (App Hosting requires Blaze). |
| Styling | Tailwind CSS v4 (`@tailwindcss/vite`), CSS-first `@theme` | Draftly tokens map to semantic utilities in one place (ADR-010) |
| Primitives | shadcn/ui components copied in as source, only those needed (for example dialog, dropdown menu, tooltip) | Radix accessibility behaviour; restyled with Draftly tokens |
| Icons | `lucide-react` | Same library as draftly-platform |
| Routing | React Router with route guards for signed-out, pending, suspended, reviewer and admin | FR-001, FR-005, FR-006 |
| Data | Firebase JS SDK (modular); repository functions in `lib/` and feature `api/` modules | Keeps Firestore access out of components |
| Runtime validation | Zod, in `contract/` | Validates documents read from Firestore, import and export payloads, and form state against the same contract |
| Server-state cache | TanStack Query, for immutable one-shot reads only (decided in Phase 03, ADR-011 §3) | Question documents, dataset metadata and statute files are immutable per dataset version. Query keys give de-duplication, retries and stale-response safety (FR-024) without custom code. Live data uses Firestore listeners, not Query. |
| Forms | No form library (decided in Phase 03) | The annotation form is a reducer plus the D3 autosave scheduler, with validation from `contract`. Admin forms have at most 3 fields. React Hook Form would duplicate both. |
| Quality | ESLint (flat config, typescript-eslint, jsx-a11y), Prettier with the Tailwind plugin | Matches draftly-platform conventions (semicolons, double quotes) |
| Tests | Vitest, Testing Library, Playwright, `@axe-core/playwright` | Same toolset pattern as draftly-platform; NFR-07 |

Proposed `frontend/` structure. Each directory is created only when needed.

```text
frontend/
  index.html
  vite.config.ts
  tsconfig.json
  package.json
  public/                   approved public assets only (favicon)
  src/
    main.tsx
    app/                    providers, router, route guards, error boundary
    styles/
      tokens.css            Draftly tokens copied from draftly-platform (ADR-010)
      globals.css           @import "tailwindcss", @theme mapping, base layer
    assets/                 approved brand marks and fonts with licence files
    components/
      ui/                   primitives (shadcn/ui source, Draftly-styled)
      layout/               app shell, panels, page header
    features/
      landing/  auth/  dashboard/  annotation/  evidence/  admin/
        (each: components/, hooks/, api/ for Firestore access, model/ for state)
    lib/                    firebase client, autosave scheduler, formatting
    hooks/                  shared hooks
    types/                  frontend-only types (domain types live in contract/)
```

Layering rule: components render and raise events. Hooks own state and
side effects. `api/` modules own Firestore and Hosting I/O. `contract/`
owns validation and business rules. Components never import the Firebase
SDK directly.

D3 safeguards belong to the annotation feature:

- 2 s debounce, at most one automatic save every 15 s while typing, and an
  immediate save on blur, navigation and submit
- an explicit Save button
- retry with backoff, with a failed save never shown as saved
- an unsaved-changes indicator
- navigation and sign-out protection

## 12. ADR-010: design system reuse from draftly-platform

Source: `Draftly-LK/draftly-platform` (public repository), commit `b7b7591`.
It was inspected read-only from a shallow clone outside this repository,
and nothing was modified. Nothing under its `inputs/`, `backend/` or
`deploy/` directories was opened.

Findings:

| Area | draftly-platform | Portal plan |
| --- | --- | --- |
| Framework | Next.js 15.5 App Router, React 19.1, TypeScript 5.8 | Vite SPA (ADR-009) |
| Tailwind | v3.4.17, JS config (`frontend/tailwind.config.ts`), `@tailwind` directives | v4 CSS-first. The config is ported by hand to `@theme`. |
| Tokens | Hex and `rgb()` CSS variables in `frontend/src/styles/globals.css` L5–100 (canvas, surface, ink, muted-ink, border*, navy-*, gold*, primary-*, teal, red, success, shadows) | Copy values verbatim into `tokens.css`, with the source path and commit in a header comment |
| Colour model | Draftly names, not shadcn names; no `--background` or `--primary` | Keep the Draftly names and add shadcn aliases (`--background: var(--canvas)`, `--foreground: var(--ink)`, `--ring: var(--ring)`, and so on) so primitives work unchanged |
| Dark mode | None. Navy surfaces use `[data-surface="inverse"]`. | Light theme only for the MVP. A dark theme would be a new design decision. |
| Type | Closed font-size scale (xs 12 to 3xl 30) scaled by `--type-scale`. IBM Plex Sans for UI, Source Serif 4 for display. Noto Sans and Serif Sinhala. | Same scale as `--text-*` theme variables. Plex and Source Serif woff2 files copied with their OFL 1.1 licence files. Sinhala fonts only if OQ-04 adds a Sinhala UI. |
| Radius and shadow | Default 12px, cards 16px, dialogs 16px, controls pill-shaped; popover, dialog, toast and sidebar shadows | Same values in `@theme` |
| Components | Hand-written `components/ui` (button, card, field, status-badge, …). `components.json` exists, but shadcn generation and `cva` are not used. | Recreate the visual variants (button primary, secondary, ghost, destructive) on shadcn primitives. No code is copied wholesale. |
| Icons | lucide-react 0.468, 16/20/24px, 1.5 stroke | Same |
| Rules in its `CLAUDE.md` L80–131 | Status shown as icon plus text, never colour alone; no zinc or slate greys; gradients only on the navy backdrop and primary button | Adopted; they match NFR-07 |
| Brand marks | `frontend/public/images/logo-mark-{black,blue,white}.png` (540×540); no licence note found | Reuse after a Draftly owner confirms use in the research portal |
| `landing-page/` | A scraped mirror of the third-party site sammylabs.com, with its own tokens, fonts (Satoshi, Erode, PerfectlyNineties) and orange brand colour | **Do not reuse anything from it.** The licences of its fonts and assets are unknown (R12). |

Compatibility issues to handle in Phase 04:

- Tailwind v3 to v4: the JS config becomes `@theme`; `tailwindcss-animate`
  becomes `tw-animate-css` (if animation is needed at all); the custom
  `rail:` variant becomes `@custom-variant`; the closed font-size scale
  must not merge with v4 defaults.
- `tailwind-merge` must be v3 or later for v4 class names. draftly-platform
  uses 2.6.
- `components.json` for a Vite project uses `rsc: false`.
- The platform documentation and code disagree on two tokens: `amber-text`
  (documented `#784405`, code uses `var(--ink)`) and `selected-bg`
  (documented `#EAF0F7`, code `#eaf0f8`). The portal follows the code and
  raises the discrepancy with the platform owners.

Drift: tokens are copied, not imported, so the portal builds and deploys
on its own. `tokens.css` records the source commit. Re-syncing is a
deliberate, reviewed change.

`DESIGN_SYSTEM.md` (tokens, typography, components, usage rules) and
`UI_UX_SPECIFICATION.md` (pages, layouts, interactions, accessibility) are
written in Phase 03.

## 13. ADR-011: frontend application architecture

Status: proposed in Phase 03 for approval. It turns ADR-009 and
`UI_UX_SPECIFICATION.md` into module, routing, state and data-access rules.
The database design is unchanged.

### 13.1 Module boundaries

```text
frontend/src/
  app/            router, providers (Session, ReviewerData, QueryClient), guards, error boundary
  components/ui/  primitives (no Firebase, no feature imports)
  components/layout/  PublicLayout, AccessLayout, ReviewerShell, WorkspaceLayout, AdminShell
  features/
    landing/  auth/  dashboard/  annotation/  evidence/  history/  guide/  account/  admin/
      each: components/  hooks/  model/ (pure state, reducers)  api/ (calls into lib/firestore)
  lib/
    firebase.ts         app, auth, Firestore (memory cache), emulator wiring in dev/test
    session/            session store (pure) and its Firebase adapter (Phase 04)
    firestore/          repositories + converters (Zod schemas from contract)
    corpus/             CorpusSource interface: StaticCorpus (D1) | FirestoreCorpus (fallback)
    autosave.ts         pure scheduler (D3), unit-tested without React
    errors.ts           Firebase error code → UI state mapping
contract/               (workspace) validation, storage conversion, exports, guide v1 text, Zod schemas
```

Dependency rules, enforced by an ESLint import-boundary rule in Phase 04:

- `components/ui` imports nothing from `features` or `lib/firestore`.
- Features never import each other, except through `app/` routes.
- Only `lib/` (`firebase.ts`, `session/`, `firestore/`, `corpus/`) imports the Firebase SDK. ESLint enforces this from Phase 04.
- Business rules (validation, storage shape, export, ordering) live only in
  `contract`.

### 13.2 Routing and guards

- **Router:** React Router with `createBrowserRouter`. Admin and workspace
  routes are lazily loaded chunks, so reviewers never download admin code.
  Hosting rewrites every path to `index.html`.
- **Guards** are nested route elements, evaluated in order:
  1. `RequireSession`: Firebase Auth state; otherwise `/sign-in?next=`.
  2. `RequireActive`: the live `users/{uid}` document; otherwise `/access`.
  3. `RequireAdmin`: the `admin` token claim, `adminRole` on the live
     `users` document and active status (option B, Phase 07); otherwise
     `/denied`.
  4. `RequireAssignment`: the question is in the live active-assignment
     set; otherwise `/denied`. A question revoked while it is open stays on
     screen read-only (ST-A6); a fresh visit is denied. Since Phase 08 an
     open question also stays when the assignment listener is refused; the
     workspace then shows the reduced lost-access view (SECURITY.md S30).
- **Guards are only for the user experience.** Firestore rules remain the
  security boundary. A guard bypassed in the browser still meets
  `permission-denied`.
- **Route table:** `UI_UX_SPECIFICATION.md` §2. URL state holds the question
  ID, the `?source=` statute location and the list filters, so reload and
  Back restore the view.

### 13.3 State management

| Kind | Holder | Notes |
| --- | --- | --- |
| Session | `SessionProvider`: Auth user, ID-token claims, live `users/{uid}` listener | Suspension or approval takes effect live (ST-A2, ST-A3) |
| Live reviewer data | `ReviewerDataProvider`: one listener on own `assignments` (uid, dataset) and one on own `reviews` (uid, dataset), exposed through `useSyncExternalStore` selectors | The dashboard, queue, workspace and history all read from these two listeners; no per-page refetch |
| Immutable data | TanStack Query: `['question', v, qid]`, `['dataset', v]`, `['instrument', v, actId]`; `staleTime: Infinity`, no refetch on focus or reconnect, `retry: 2` for network errors only | Dataset content never changes within a version (FR-045) |
| Review editing | `ReviewEditor` (Phase 07) via `useReviewEditor`: `base` (stored body plus revision from the listener), `draft` (`ReviewFields`), dirty flag, save state SV-0 to SV-6, conflict snapshot, lock | Pure model, unit-tested; it holds the D3 autosave scheduler |
| UI | Component state and URL | No global store library |

Conflict detection (FR-036): when the listener delivers a revision greater
than `base.revision` while the draft is dirty, the reducer enters SV-5. If
the draft is clean, the new revision becomes the base silently.

Saves always write `revision = base.revision + 1`. A rules rejection
caused by a stale revision also ends in SV-5.

**As built in Phase 07.** The reducer is a plain class,
`features/annotation/model/review-editor.ts` (`ReviewEditor`), read through
`useSyncExternalStore`. It has no React or Firebase dependency, and it is
tested with a fake clock and a fake writer (F-U6).

- **One write in flight.** Snapshots that carry the client's own pending
  writes are ignored. Local edits made during a save are kept and saved
  next.
- **Autosave (D3).** 2 s after the last edit, and at least 15 s after the
  previous automatic save. A blur, the Save button, Ctrl/Cmd+S,
  navigation, question change and sign-out flush at once.
- **Retries.** Transient failures (`unavailable`, `deadline-exceeded`,
  `resource-exhausted`, `aborted`, `internal`, `unknown`, `cancelled`) are
  retried after 2, 4, 8 and 16 s, then every 30 s. Refusals
  (`permission-denied`, `unauthenticated`, invalid data, too large) stop
  and explain. Offline, the save is queued and the
  status says "Offline: not saved"; `flush()` reports false at once so
  navigation and sign-out never wait on it.
- **Status.** "Saved" and "Submitted" appear only after the server
  acknowledges the write.
- **Submission.** Waits for any save in flight, then one batch (review
  plus audit). If the acknowledgement is lost, the editor reads the review
  from the server, and a matching submitted revision and body count as
  success, so a submission is never repeated.
- **Locks.** Submitted, revoked (ST-A6) and suspended (ST-A3) make the
  form read-only and keep unsaved text visible.
- **Unsaved-work registry (`app/unsaved-work.tsx`).** Sign-out flushes
  with a 10 s limit and asks before discarding. The tab warns before
  closing, and `RequireActive` keeps the workspace on screen when a
  suspension arrives with unsaved text.

### 13.4 Data access (repositories in `lib/firestore`)

| Repository | Operations | Rules path exercised (POC-A tests) |
| --- | --- | --- |
| `usersRepo` | `ensurePending()` (create own pending doc), `watchMe()`, `setLastQuestion()` | T1 |
| `assignmentsRepo` | `watchMine(v)`; admin: `assign()` (one batch: assignment plus audit), `revoke()` | T1, T2, T11 |
| `reviewsRepo` | `watchMine(v)` (in `reviewer-backend`, with the full stored body and the pending-write flag), `saveDraft(meta, body, revision, create)` (create: full document; update: state, revision, body fields and `updatedAt`), `submitReview(...)` (batch: review plus `audit/submit__{aid}`), `readReviewFromServer(meta)` (idempotent-submit check). Built in Phase 07 as `lib/firestore/reviews-repo.ts`. | T4–T11, F-I3 |
| `datasetsRepo` | `getDataset(v)`, `getQuestion(v, qid)` | T2, T3 |
| `adminRepo` | Built in Phase 08 as `lib/firestore/admin-repo.ts` behind the `AdminBackend` interface (`lib/admin/backend.ts`): `listUsers`, `listDatasets`, `progress` and `coverage` (`count()` aggregations), `questionPage` and `auditPage` (50 per page, cursor), `preview`, `assign` and `revoke` (one batch each with the audit event; a refused write is re-read from the server and reported as skipped when it was already done), `assignmentsOf`, `changeAccount` (server re-read and stale check, pseudonym checks, then user plus registry plus audit with `detail` in one batch) | T19 (administration), F-I4 |
| `corpusSource` | `getInstrument(v, actId)`, `getSection(v, sectionId)`: static file (D1) or Firestore documents (fallback, built in Phase 06) | T16, T17 |

- Converters validate every document read with Zod schemas from
  `contract`. A malformed document gives ST-D6 for that item, never a
  crash.
- Writes are built only from `contract` functions, so the client writes
  exactly the representation the rules and exports expect.
- **Error mapping (`lib/errors.ts`):**

  | Firebase error | UI state |
  | --- | --- |
  | `permission-denied` | Re-check access (ST-A3, ST-A4 or ST-A6), or SV-5 for a stale revision |
  | `unauthenticated` | ST-A5 |
  | `unavailable`, `deadline-exceeded` | SV-3 or SV-4, ST-D4 |
  | `resource-exhausted` | ST-D5 |
  | anything else | ST-D3 |

### 13.5 Firestore client settings, reads and cache invalidation

- **Cache:** `initializeFirestore(app, { localCache: memoryLocalCache() })`.
  There is no IndexedDB persistence, so no review data stays in the browser
  after sign-out or tab close. This meets FR-005 on shared computers. The
  cost is that a reload re-reads the session data.
- **Reads per reviewer session**, estimated from the rules:

  | Step | Reads |
  | --- | --- |
  | User document | about 2, including rule lookups |
  | Assignments listener | about 30 |
  | Reviews listener | about 30 |
  | Assigned question documents | about 30, plus 2 rule lookups each |
  | **Total** | **about 150 per session** |

  After that:
  - navigating between questions costs 0 reads
  - a draft save costs 2 rule lookups (billed as reads) and 1 write
  - statute views cost 0 Firestore reads with D1 (HTTP cache, versioned
    immutable URLs), or 1 read per section the first time without D1

  Firestore bills a listener that reconnects after more than 30 minutes
  offline as a new query. This is to be confirmed on the controlled
  project (ADR-012).
- **Invalidation:**
  - **Immutable data:** never invalidated within a dataset version. A new
    active version changes the query keys.
  - **Live data:** kept current by the listeners. There is no polling.
  - **Admin counts:** refreshed on demand only (Refresh button,
    `staleTime: Infinity` under `["admin", ...]` keys). Measured in F-I4:
    an overview refresh is 5 + 4 per reviewer aggregation reads (21 for
    the demo's 4 reviewers); coverage of 50 questions is 150 reads; an
    approval is 3 writes, an assignment 2, a revocation 2.
  - **Lost access (Phase 08):** `AccessCleanup` removes cached queries the
    account may no longer read: `["admin", ...]` when admin rights end,
    the question document when its assignment is revoked, everything when
    the account stops being active (SECURITY.md S30).
- **Sign-out:** unsubscribe all listeners, `queryClient.clear()`, reset
  the editor reducers, `terminate(firestore)`, then `signOut()`. An E2E test
  covers the A-then-B account switch (U-E7).
- **Prefetch:** none at first. Adding a next-question prefetch must be
  justified by measured latency (NFR-05) against its read cost.

### 13.5A Administration (Phase 08)

- `/admin` is lazily loaded (a layout chunk and one chunk per page): `AdminLayout` (sidebar at 1024 px and wider,
  a drawer below) with Overview, Reviewers, Assignments, Datasets, Audit
  history and Exports as child routes. The chosen dataset is in
  `?dataset=` and the chosen reviewer in `?reviewer=`.
- Pages depend on the `AdminBackend` interface, provided by
  `AdminBackendProvider` (which lazy-loads the Firestore implementation)
  or replaced in tests by `test/fake-admin-backend.ts`.
- Batch assignment is sequential, one batch per question, with progress,
  Stop and a final summary of assigned, skipped and failed items. Each
  write is independent, so a failure part-way leaves a consistent state
  and the summary says what to retry. Up to 144 questions per run.
- Exports stay the operator CLI (D11). The Exports page shows the command
  and the counts. The reviewer self-export on `/history` builds the legacy
  JSON and CSV in the browser from the reviewer's own submitted reviews
  with the same `contract` functions as the CLI, so the files are equal
  byte for byte (F-U10, F-E41).

### 13.6 Build, hosting and security headers

- **Build:** Vite produces content-hashed assets in `frontend/dist/`. Hosting
  serves `index.html` with `no-cache` and the hashed assets with
  `immutable`.
- **CSP (Phase 09):**
  - `default-src 'self'`
  - `script-src 'self' https://apis.google.com` (for the Google sign-in
    pop-up helper)
  - `connect-src` for the Firestore, Identity Toolkit and Secure Token
    endpoints
  - `frame-src 'self'` and `https://*.firebaseapp.com` (the auth iframe).
    As built in Phase 09, `accounts.google.com` is not framed: the Google
    page opens in the sign-in pop-up window. Confirm with real Google
    sign-in on the controlled project (§14.3).
  - `font-src 'self'`, `img-src 'self' data:`, `frame-ancestors 'none'`
- **Auth domain:** set `authDomain` to the Hosting domain. Browsers that
  partition third-party storage break redirect sign-in otherwise. Verify on
  the controlled project.

### 13.7 `ignore-scripts=true` compatibility (Phase 04 check)

The frontend toolchain gets its native binaries mostly from per-platform
optional packages, not install scripts:

- Vite (esbuild and Rollup)
- `@tailwindcss/vite` (Oxide and Lightning CSS)

Playwright browsers are installed by an explicit `npx playwright install`
step, not by a postinstall script.

Phase 04 runs `npm ci`, `build`, `typecheck` and the tests with
`ignore-scripts=true`, and records the result. If a package truly needs
its script, it is allowed individually and documented. The global setting
stays on.

## 14. ADR-012: operations (backup consistency, authentication recovery, cloud verification)

Status: proposed in Phase 03. These procedures become runbooks in Phase 10
and are required before production data exists.

### 14.1 Production backup consistency

The POC-B backup reads documents one at a time, so a backup taken while
reviewers are working may not be a single point in time. For example, an
audit event could be read before the submission it belongs to. Layers of
protection:

1. **Point-in-time reads.**
   - Firestore can read data as of a recent `readTime`, using read-only
     transactions and queries.
   - The production backup reads every known collection at one `readTime`:
     `users`, `datasets` and its `questions` and `agentNotes`,
     `assignments`, `reviews` and `audit`.
   - It also checks that no unknown collection exists, because collection
     listing cannot use `readTime`.
   - The retention window for past reads on Spark, and emulator support,
     are verified on the controlled project (§14.3). Until then this layer
     counts as unproven.
2. **Quiet window.** The scheduled daily backup runs outside review hours
   (proposed 02:00 Asia/Colombo, to be agreed with OQ-01).
3. **Consistency gate.** The manifest's `relationshipProblems` must be
   empty. Restore refuses a backup with problems unless the operator
   explicitly accepts them, as already built. A flagged backup is re-taken.
4. **Immediate verification.** Each backup is decrypted and validated
   (`draftly-portal-ops verify`) straight after it is written.
5. **Restore drill.** A weekly restore into the emulator compares hashes
   and measures restore time against the RTO.
6. **Retention and storage.** Proposal: 14 daily and 8 weekly encrypted
   backups, in two team-controlled locations outside Git. This needs team
   approval (NFR-10).
7. **Key custody (R13).** The research lead nominates a backup key
   custodian and a sealed second copy **before production data exists**.
   This is a blocking item for Phase 10.

### 14.2 Authentication recovery

| Situation | Procedure | Who | Audit |
| --- | --- | --- | --- |
| Reviewer loses access to their Google account | 1. Admin suspends the old account. 2. The reviewer signs in with a new account, which arrives as pending. 3. The operator runs `relink` (built in Phase 09; `docs/guides/operator-guide.md`). `relink` copies the pseudonymous `reviewerId` to the new account, moves active assignments and drafts to new assignment keys, and leaves submitted reviews immutable under the old UID; exports group by `reviewerId`, so the work stays together. 4. Admin approves. | Admin, operator | `user` events plus a `relink` event |
| Reviewer account suspected compromised | Suspend at once; it takes effect on the next request (rules read status). Revoke sessions from the Google account side. Review the audit events and that reviewer's recent drafts. | Admin | `user` event |
| Admin account compromised | Operator removes the `admin` claim and suspends the account. Review audit events since the suspected time. Rotate operator credentials if they could be affected. | Operator | `user` event; incident note |
| Accidental suspension | Admin reactivates (`statusRevision + 1`). Drafts and submissions are untouched. | Admin | `user` event |
| Backup key lost | Old backups are unrecoverable. Generate a new key, take a new backup at once, and record the incident. | Key custodian | Incident note |
| Project lost or migrated | Restore needs both Firestore data and Auth accounts with the same UIDs. `firebase auth:export` (encrypted, stored with the Firestore backup) and `firebase auth:import` are expected to keep UIDs. **Unverified until §14.3.** Until verified, the scripts refuse cross-project restore (R14). | Operator | Incident note |

### 14.3 Controlled cloud verification (Phase 10 gate)

A separate, non-production Firebase project on Spark, with synthetic data
only. Its owner is named under OQ-02, and the region is chosen under D6
before it is created. The project must pass:

| Check | Pass criterion | Risk |
| --- | --- | --- |
| Deploy rules and indexes | Deploy succeeds; the rules match the tested file byte for byte | R10 |
| Rules smoke suite with the real client SDK and test accounts | The T1–T11 representative cases behave exactly as in the emulator | R10 |
| Expression headroom | A calibration ruleset deployed to the test project shows the same limit behaviour; worst-case headroom at least 20% | R10, R15 |
| Backup at one `readTime` and restore drill | Point-in-time read works within the Spark retention window; restore verifies; restore time recorded against the RTO | NFR-10 |
| Auth export and import | UIDs preserved into a second test project; Google sign-in maps to the same UID | R14 |
| Quota measurement | A scripted reviewer session's measured reads and writes compared with §15; differences explained | NFR-11 |
| Quota exhaustion behaviour | Confirmed from Firebase documentation or support (not by exhausting a shared project): daily reset or month-long cut-off | R1 |
| Sign-in | Pop-up and redirect sign-in work in current Chrome, Firefox and Edge, with the CSP applied | NFR-08, NFR-12 |
| Real Google OAuth | Consent screen, authorised domains, and a real Google account mapping to the same UID on every sign-in (the emulator's unsigned test tokens prove none of this) | FR-002 |
| Refresh-token revocation | After `admin revoke`, the next forced refresh fails and the session ends ("Your session ended"); the Auth emulator does not enforce this | R10, ADR-006 |
| Headers | CSP and security headers present; no CSP violations in the core flows | NFR-12 |

Evidence goes into `CLOUD_VERIFICATION_REPORT.md`. A failed check blocks
the pilot until it is resolved or a decision is recorded.

## 15. Quota model (estimate, not a measurement)

Assumptions: 10 active reviewers; 15 questions per reviewer-day; two
sessions per reviewer-day; about 30 assignments per reviewer; the session
read pattern of ADR-011 §13.5 (assigned questions read once per session,
then cached). Autosave follows D3 as approved: 2 s debounce and a 15 s minimum
interval. Evidence comes from Hosting if D1 is confirmed; otherwise
section reads add about 1 read per section opened.

| Action | Firestore reads | Writes |
| --- | --- | --- |
| Session start: user doc, assignments, reviews and assigned question docs (ADR-011 §13.5) | about 150 | 0 |
| Open a question (already cached) | 0 | 0 |
| Record `lastQuestion` | about 1 | 1 |
| Draft save: 2 rule lookups | 2 | 1 |
| Submit: lookups, review and audit in one batch | about 4 | 2 |

| Scenario | Saves per question | Reads per day | Writes per day |
| --- | --- | --- | --- |
| SRS §8 provisional | 20 | about 10,000 | about 3,500 |
| Moderate editing | 40 | about 16,000 | about 6,500 |
| Heavy editing | 80 | about 28,000 | about 12,500 |

These leave headroom under 50,000 reads and 20,000 writes per day, but
admin dashboards, retries and backups add to them. The emulator does not
report billed reads, so these counts are derived from the rules (lookups
per request, verified to stay within the 10 and 20 limits) and must be
measured in a real project during the pilot (NFR-11).

Phase 06 measured the client side against the emulator with the real
dataset (`PHASE_06_REPORT.md` §7). A session start with 10 assignments
costs 27 document reads plus 22 rule lookups. Scaled to 30 assignments,
that is about 154, against the 150 estimated here. The Firestore corpus
fallback costs 2 reads, not 1, for the first view of a section. A dataset
import costs about 4,960 writes and about 9,900 verification reads.

## 16. Risks

| ID | Risk | Likelihood | Impact | Mitigation |
| --- | --- | --- | --- | --- |
| R1 | Spark quota exhaustion shuts Firestore off until month end (docs conflict) | Low–medium | High | Confirm before pilot; D3 throttling; monitor usage daily; operator runbook; never enable billing without approval |
| R2 | Rules cannot express a validation within limits | Low (POC-A passed) | High | Headroom test in CI; Supabase fallback |
| R3 | Rule logic diverges from legacy UI semantics | Low (0 of 1,000 parity mismatches) | High | Three-way parity tests kept in CI |
| R4 | Reviewers find agent assessments in the public repository | Medium | Medium (research validity) | LQ-09 decision; documented limitation |
| R5 | Operator credential leak (Admin SDK) | Low | High | Keys outside repo, least privilege, `.gitignore` guards, rotation |
| R6 | Wrong Firestore region or account ownership is permanent | Medium | Medium | D6 before project creation |
| R7 | Toolchain drift | Low | Low | Node 24 LTS (supported to April 2028) and Temurin JRE 21, both user-level; `engines` and `.nvmrc` pinned. `@firebase/rules-unit-testing` 6 needs Node 24.12 or later. |
| R8 | Organisation policy blocks service-account key creation | Unknown | Medium | Decide credential method with the project owner (OQ-02) |
| R9 | Concurrent edits from two tabs lose work | Low | Medium | Revision field enforced by rules (FR-036); verified in T10 |
| R10 | Production rules evaluation differs from the emulator (expression accounting, limits) | Low–medium | High | Worst-case headroom 29%; re-run the rules suite against a controlled project before the pilot (Phase 10); keep the headroom test in CI |
| R11 | Known advisories in dev and test tooling (`npm audit`: 20 entries from 6 root causes; see `POC_B_REPORT.md` §5). None is on the operator-script runtime path; no compatible fix exists upstream. | Medium | Low–medium (developer machines and CI) | Accepted with mitigations and re-check triggers; `npm audit` in CI from Phase 04; never use `--force` downgrades |
| R12 | Unlicensed third-party assets enter the portal from draftly-platform `landing-page/` | Low | Medium | ADR-010 excludes that directory; licence files required for every reused asset |
| R13 | Backup key lost (backups unreadable) or leaked (backups readable and forgeable) | Low | High | Named key custodian, second sealed copy in the team secret store, `0600` files, rotation procedure (Phase 10 runbook) |
| R14 | Firebase Auth accounts are not in the backup; restoring into a new project breaks UID mapping | Low | Medium | Restore refuses a different project; account re-linking procedure needed before any project migration (Phase 10) |
| R15 | Rules regressions erode the 29% evaluation headroom as features grow | Medium | High | `headroom.test.ts` gate (at least 20%) runs with every rules change and in CI |
| R16 | A dataset import or verification on Spark uses a large share of the daily quota (about 25% of writes, 20% of reads) | Medium | Medium | Import and verify outside review hours; measure `listDocuments` billing on the controlled project |
| R17 | Corpus files fail the provenance check after a line-ending conversion (Windows `autocrlf`) | Low | Low | Clear error; runbook note in Phase 10 |

## 17. Traceability

| SRS ID | Decision(s) |
| --- | --- |
| FR-001 to FR-006 | 001, 006, 009 |
| FR-010 to FR-016 | 001, 009; `DATABASE_DESIGN.md` §3 |
| FR-015, NFR-07 | 009, 010, 011; `DESIGN_SYSTEM.md`, `UI_UX_SPECIFICATION.md` |
| FR-020 to FR-024 | 005, 009 |
| FR-025, FR-037 | 004 |
| FR-030 to FR-036, FR-038 | 003, 009 (D3); `DATABASE_DESIGN.md` §4–5 |
| FR-040 to FR-047 | 002, 006, 007; `DATABASE_DESIGN.md` §6–7 |
| NFR-01, NFR-11 | 001, 005, 011, §15 |
| NFR-02, NFR-12 | 003, 006; `SECURITY.md` |
| NFR-04, NFR-06 | 003, 009, 011, §15 |
| NFR-09 | 003, 008, 009, 010 |
| NFR-10 | 007, 012; `POC_B_REPORT.md` |
