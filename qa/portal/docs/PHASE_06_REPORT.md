# Phase 06 report: research data integration

| Field | Value |
| --- | --- |
| Date | 2026-12-06 |
| Branch | `feature/legal-annotation-portal` (local commits; not pushed) |
| Scope | Dataset preparation from the legacy build, typed validation, versioned artifact, emulator-only import with resume and verification, corpus fallback (ADR-005), reviewer assignments in rules, live reviewer dashboard, data-access foundation for Phase 07. Emulators only; no real Firebase project. |
| Result | 280 of 280 Vitest tests (212 existing, 68 new) and 24 of 24 Playwright tests (16 existing, 8 new). All quality gates pass. |
| Local review | Portal `http://127.0.0.1:5180/`, Auth emulator on 9099 and Firestore on 8080, seeded with the real dataset and synthetic assignments (§6) |

## 1. Summary

The 144 benchmark questions now reach the portal through the legacy
pipeline itself. `scripts/prepare/legacy_bundle.py` imports
`qa/application/build.py` unchanged and only redirects its output
directory. The portal then:

1. checks the bundle against the frozen inputs (corpus file hashes, a
   recomputed corpus fingerprint and a recomputed draft version)
2. validates every record with strict Zod schemas from `contract`
3. checks every reference
4. splits restricted agent assessments into their own documents
5. writes a deterministic, versioned artifact outside Git

The operator import loads that artifact into the emulator as a staged
dataset. It verifies every document by reading it back, then activates the
dataset one way. Reruns write nothing. An interrupted import resumes. A
changed artifact under an imported version is refused.

Reviewers see their real assigned questions, progress and statuses on the
dashboard, through two live listeners and cached question documents. The
rules, not the UI, decide what each reviewer can read.

Everything imported keeps `status: "unverified"`. Nothing in this phase
adds, edits or assesses legal content.

## 2. What was built

| Area | Implementation | SRS, AC or spec |
| --- | --- | --- |
| Legacy reuse | `scripts/prepare/legacy_bundle.py` runs `build.build()` from `qa/application/build.py` with `OUTPUT` redirected to a temporary directory. `qa/application/` and `qa/data/` are not modified. Output is byte-identical to the existing `qa/application/dist` bundle. | FR-044, DATABASE_DESIGN §6 step 1 |
| Typed schemas | `contract/src/dataset.ts`: strict schemas for the legacy bundle, the reviewer-visible question, agent notes, instrument, section, dataset, assignment and review status documents | FR-044, ADR-011 §13.4 |
| Provenance checks | Corpus file hashes against `qa/data/corpus/manifest.json`; corpus fingerprint recomputed as `scripts/statutory-qa/build_corpus.py` does; draft version recomputed as `build.py` does; SHA-256 of all 193 input files recorded; `sourceCommit` only when every input is committed | FR-044, NFR-14 |
| Integrity checks | 144 distinct questions in legacy order; distinct citation, claim and fact IDs per question; every claim citation and added-fact reference resolves; every citation's section and instrument exist; pinpoints lie inside their section; every amendment target and linked section resolves; table of contents and sections agree; agent notes cover exactly each question's citations | FR-020, FR-044 |
| Restricted split | Reviewer documents carry no agent label, rationale, verifier note, blocker, research status or verified-pass flag. They go to `datasets/{v}/agentNotes/{qid}`, which no client can read. | FR-025, ADR-004 |
| Artifact | `dataset prepare --out <dir>`: `manifest.json` plus four JSONL files, mode `0600`, refused inside any Git work tree; byte-identical across runs | FR-044, NFR-14 |
| Import | `dataset import`: staged, then batched writes, read-back hash verification, extra-document check and a one-way activation in a transaction with an audit event. Rerun of an active version: verify only, 0 writes. Staged rerun: rewrites only missing or different documents. | FR-044, FR-045, NFR-04 |
| Verify | `dataset verify`: read-only comparison of the emulator with the artifact; reports mismatched, missing and extra documents | FR-044, FR-046 |
| Corpus fallback | `datasets/{v}/instruments/{actId}` (metadata and table of contents) and `.../sections/{local}`. Rules: any active user may get; nobody lists or writes. | ADR-005 fallback, FR-021 to FR-023 |
| Assignment restrictions | Unchanged rules from POC-A, now tested against the real dataset: question reads need an active assignment; list queries must filter on the caller's UID | FR-010, NFR-02 |
| Demo data | `demo-seed` now also prepares and imports the dataset and writes synthetic assignments, revocations and reviews (§6). Reviews say "Synthetic demo record for local testing. Not a legal assessment." | Phase 06 requirement 13 |
| Data access | `lib/firestore/`: converters, error mapping, read meter, `datasets-repo` (TanStack Query options), `reviewer-backend` (two uid-filtered listeners, `setLastQuestion`); `lib/reviewer-data/` store with the session's `ListenerRegistry`; `lib/corpus/` `CorpusSource` with the Firestore implementation | ADR-011 §13.3–13.5 |
| Dashboard | P05: progress, Continue, search (legacy semantics), status filter and search in the URL, status badges with icons, server times, live updates, skeleton with "Still loading…" and Retry, empty, error (permission, offline, quota, other) with reference codes, malformed-record notice, per-row question errors, dataset selector when several versions are assigned | P05-1 to P05-7, ST-D1 to ST-D6 |
| Question route | `/review/:datasetVersion/:questionId` behind `RequireAssignment`; a read-only preview of the scenario, added facts and question, with a notice that the workspace is Phase 07. Opening it records `lastQuestion` (one write, only when it changes). | ST-A4, ST-A6, FR-012, FR-016 |
| New primitives | `StatusBadge`, `Skeleton`, `EmptyState`, `SearchInput`, `Progress` (`DESIGN_SYSTEM.md` §6.1) | NFR-07 |

### Not built in this phase

- **The annotation workspace (P06 to P10).** It is Phase 07. The question
  page is a placeholder, and nothing can be reviewed yet.
- **Static corpus files (D1).** D1 is still open, so the corpus is in
  Firestore behind `CorpusSource`. No statute file is published.
- **Admin assignment screens.** They are Phase 08. Assignments come from
  the demo seed or the Admin SDK.

## 3. Dataset as imported

| Item | Value |
| --- | --- |
| Dataset version | `sqa1-46b358e129bd-f119236b806f-g1` (as documented in DATABASE_DESIGN §3.2) |
| Corpus fingerprint | `f119236b806f0ff2e3d905c120e3a7319a497e8b7eea085655ef17e34fce9d30` (recomputed) |
| Draft version | `46b358e129bd1eb7deea7bcdb10e20f8eeac92385dccdef1f1b11e3c10b2a281` (recomputed) |
| Guideline version | `1` |
| Questions, matters | 144, 92 |
| Citation entries, distinct citation IDs | 1,587, 1,328 |
| Claims, added facts | 1,734, 314 |
| Questions with an agent blocker | 95 |
| Instruments, sections | 112, 4,557 |
| Firestore documents | 4,957 (144 questions, 144 agent notes, 112 instruments, 4,557 sections), plus the dataset document |
| Content hash | `11e6eb856b6bf546591cdabdeb33965e65e1003d6b3dfddd853fdd82ac009040` |
| Status | `unverified` |

## 4. Findings

1. **Background fact labels are not records.** Claims cite 894 `BG-<n>`
   labels and 20 named variants (for example `BG-kapila-intestate-1`).
   These are free labels for facts quoted from the original scenario
   (`scripts/statutory-qa/prompts/researcher.md`, rule 9). No record
   defines them, so they cannot be resolved or shown as linked facts. The
   check requires every `FACT-...` reference to resolve and accepts `BG-`
   labels as they are. Nothing was invented for them. Phase 07 should show
   them as plain labels; LQ-11 asks the research lead whether that is
   acceptable.
2. **The legacy pipeline is deterministic.** Two runs of the redirected
   build, and of `dataset prepare`, are byte-identical. The bundle equals
   the existing `qa/application/dist` output.
3. **The corpus fingerprint can be reproduced.** It is the SHA-256 of
   each act's `source_file` and `source_sha256` in `acts.jsonl` order.
   Preparation recomputes it instead of trusting the manifest.
4. **Line endings matter.** The corpus file hashes are of raw bytes. A
   checkout that converts line endings (Git `autocrlf` on Windows) would
   fail the provenance check. That is the correct outcome, but the error
   needs a runbook note for Windows operators (Phase 10).
5. **Imports are cheap in writes but expensive in verification reads.** A
   first import makes 4,960 writes, about 25% of the Spark daily write
   quota. Verifying it reads every document back and lists every
   collection: about 9,900 reads, about 20% of the daily read quota. A
   repeated import of an active version costs the same reads and 0 writes.
   On a real project, schedule imports and verifies outside review hours.
   Whether `listDocuments` is billed per document must be measured there.

## 5. Quality gates

| Gate | Result |
| --- | --- |
| Vitest (rules, contract, scripts, frontend, frontend-emulator) | 280 of 280 pass (212 existing, 68 new); log `reports/raw/phase06-run.log`, JSON `reports/raw/phase06-vitest.json` (not committed) |
| Playwright (Chromium, production build, emulators) | 24 of 24 pass (16 existing, 8 new); log `reports/raw/phase06-e2e.log` |
| Legacy parity (T11) | Unchanged: 0 mismatches in 1,000 generated fixtures |
| Rules headroom (T14) | Worst case 29% (submit, update path); the gate is 20%. The new corpus rules sit outside the review paths. |
| Lint, format, typecheck | Pass |
| Dependency gate | 28 advisories, all in the reviewed allowlist; none new |
| Production build | Pass. The dashboard is a 20.7 kB lazy chunk; the question page 4.7 kB. |
| Markdown lint | 0 issues (§10) |

### New tests

| ID | File | What it proves | SRS |
| --- | --- | --- | --- |
| T16 | `firebase/tests/corpus.test.ts` (10) | Active users get instruments and sections without an assignment. Anonymous, unregistered, pending, suspended and suspended-admin users cannot. Nobody lists or writes. | FR-021, NFR-02 |
| T17 | `scripts/test/dataset.test.ts` (20) | Determinism; versions and counts; all 144 questions rebuild the legacy records byte for byte; all 112 instruments and 4,557 sections rebuild the legacy act files; every reference resolves; no restricted key or text in reviewer documents; rejection of corrupted files, duplicate IDs, unresolved claim, fact and section references, orphaned sections, missing notes, unsupported format and guideline versions, forged version IDs, Git output paths and non-emulator targets; interrupted import resumes and repairs a damaged staged document; repeated import writes nothing; the same version with different content is refused; version B leaves A intact; verify detects drift and extra documents; reviewers see only their assignments, cannot read unassigned, revoked or other reviewers' questions, and nobody (admin included) reads agent notes | FR-010, FR-025, FR-044, FR-045, NFR-04, NFR-14 |
| C-D | via T17 | `contract` dataset schemas, split and merge | FR-044 |
| F-U5 | `features/dashboard/model.test.ts` (8) | Progress 3/10 example; active and version filtering; legacy search; filters; Continue rules; several versions | FR-010, FR-011, FR-016 |
| F-U6 | `lib/reviewer-data/reviewer-data-store.test.ts` (4) | Live updates; registry disposal on sign-out; error and retry; late snapshots ignored | FR-005, FR-010 |
| F-U7 | `lib/firestore/model.test.ts` (3) | Converters, malformed counting, error mapping | ST-D6, U-U6 |
| F-C1 | `app/guards.test.tsx` (+7) | Assigned question opens and records `lastQuestion`; other reviewer's, revoked and other-version URLs go to `/denied`; live revocation; signed-out and pending users | ST-A1, ST-A2, ST-A4, ST-A6 |
| F-C3 | `features/dashboard/reviewer-home.test.tsx` (12) | Skeleton, empty, ready, Continue, URL filters, live assignment changes, four error kinds with retry, malformed records, per-row question errors | P05, ST-D1 to ST-D6 |
| F-C4 | `app/data-cleanup.test.tsx` (2) | Account switch and ended session close the reviewer listeners and empty the research cache; B never sees A's questions | FR-005 |
| F-I2 | `lib/firestore/reviewer-data.integration.test.ts` (2) | Real emulator session: measured reads (§7); cached rereads cost 0; corpus reads; `lastQuestion`; second reviewer's isolation after sign-out | FR-005, FR-010, NFR-11 |
| F-E17 to F-E24 | `e2e/dashboard.spec.ts` (8) | Real UI: queue, progress and statuses; URL filters after reload; question page and Continue; denied direct URLs; no `agentNotes` request and no blocker text in the built assets; account switch; live new assignment; axe on the populated dashboard and the question page | FR-010 to FR-016, FR-025, NFR-07 |

Three existing tests changed:

- **F-C2 (unit) and F-E4 (Playwright).** They used
  `/review/demo/M999-Q01` as an unknown path. That path is now a real,
  guarded route, so both use `/no-such-page/...`.
- **F-E16.** It now waits for sign-out's own navigation before signing in
  again. The old test passed only through timing, and a slower run exposed
  the race.

## 6. Local demo

The emulators and the dev server are running. To start them again from
`qa/portal`:

```bash
export PATH="$HOME/.local/opt/node24/bin:$HOME/.local/opt/jre21/bin:$PATH" JAVA_HOME="$HOME/.local/opt/jre21"
npm run emulators      # terminal 1
npm run demo:seed      # terminal 2: accounts, dataset prepare + import, assignments
npm run dev            # http://127.0.0.1:5180/
```

| Account | What to look at |
| --- | --- |
| `reviewer.one@example.test` (R01) | 10 assignments, 3 submitted, 2 drafts: "3 / 10 submitted", Continue, search, filters, the question page. One revoked assignment is not listed. |
| `reviewer.two@example.test` (R02) | 6 assignments, two shared with R01; none of R01's other questions; one draft |
| `suspended.reviewer@example.test` | 3 assignments, but the access page only; the rules deny every question and section |
| `admin@example.test` | Admin home; no assignments of its own |
| `pending.reviewer@example.test` | Waiting for approval |

Things to try:

- **Direct URLs.** As R01, open
  `/review/sqa1-46b358e129bd-f119236b806f-g1/M079-Q03`. It is assigned only
  to R02, so the page shows "You don't have access".
- **Live changes.** Run `npm run demo:seed` while signed in. The
  dashboard resets to the demo state without a reload.
- **Operator commands.**

  ```bash
  npm run ops -- dataset prepare --out /tmp/draftly-dataset
  FIRESTORE_EMULATOR_HOST=127.0.0.1:8080 npm run ops -- dataset verify --project demo-draftly-portal --in /tmp/draftly-dataset
  FIRESTORE_EMULATOR_HOST=127.0.0.1:8080 npm run ops -- dataset import --project demo-draftly-portal --in /tmp/draftly-dataset
  ```

  The import reports `already-active` and 0 writes.

## 7. Firestore reads and writes against the quota model

Measured in F-I2 with the real repositories against the emulator. Reviewer
one has 11 assignments (10 active), 5 reviews and 10 question documents.
Client reads are counted as Firestore bills them: one per document a get
returns, and one per document added or changed in a listener snapshot. Rule
lookups are not visible to the client; they are counted from the rules.
The emulator does not report billed reads, so these numbers still need
confirming on the controlled project (ADR-012 §14.3).

| Step | Measured client reads | Rule lookups (from the rules) | Total |
| --- | --- | --- | --- |
| Profile listener | 1 | 0 (own document) | 1 |
| Assignments listener | 11 | 1 (`isActive`) | 12 |
| Reviews listener | 5 | 1 | 6 |
| 10 question documents | 10 | 20 (`users` and assignment per get) | 30 |
| **Session start, 10 assignments** | **27** | **22** | **49** |
| Revisit any question (cached) | 0 | 0 | 0 |
| A live change to one own document | 1 | 0 | 1 |
| First view of an instrument's contents | 1 | 1 | 2 |
| First view of a section | 1 | 1 | 2 |
| Record `lastQuestion` | 0 | 0 (the owner branch reads no other document) | 0 reads, 1 write |

Scaled to the model's 30 assignments with 30 reviews, a session start is
about 1 + 31 + 30 + 30 + 62 ≈ 154 reads. ARCHITECTURE §15 estimates about
150, so the model holds.

The Firestore corpus fallback costs 2 billed reads for the first view of
each section in a session, against the model's 1, because of the
`isActive` lookup. With 15 questions a day and about 3 sections each, that
adds about 90 reads per reviewer-day: about 900 a day for 10 reviewers,
under 2% of the daily read quota. D1 would remove it.

| Operation | Writes | Reads |
| --- | --- | --- |
| First import | 4,960 (4,957 documents, dataset create, activation, audit) | about 9,916 (read-back plus listing) |
| Repeated import of an active version | 0 | about 9,915 |
| Resume after 3 of 13 batches | 3,760 | about 14,900 (hash check of every document, then verification) |
| Demo seed (assignments, audits, reviews) | 50 | 2 queries |

## 8. Immediate admin revocation at the database boundary (investigation)

Today `isAdmin()` trusts the `admin` token claim, together with an active
`users` document. A revoked claim keeps working until the token refreshes,
up to an hour, unless the account is suspended (T15, ADR-006). Phase 06
requirement 23 asked for the options. No change was made.

| Option | How it works | Extra billed reads | Security | Cost and risk |
| --- | --- | --- | --- | --- |
| A. Suspend (current) | Set `users.status` to `suspended` | 0 | Immediate on the next request | Also stops the person's reviewer work |
| B. Role mirrored in `users` | `isAdmin()` also requires `users/{uid}.adminRole == true`, which only the operator (Admin SDK) sets. Revoke clears the field and the claim. | 0: `isActive()` already reads that document in the same request, and repeated `get()` of one document in a request is billed once. Confirm on the controlled project. | Immediate. Needs both the claim and the field, so neither alone grants admin rights. | One rules line plus the operator script. The two sources can drift if a step fails, so the script writes the field first on revoke. The field must stay out of `adminUpdateOk`'s allowed keys, as `status` and `reviewerId` already are. |
| C. Token age check | `users/{uid}.adminRevokedAt`; `isAdmin()` requires `request.auth.token.auth_time` to be later. This is Firebase's documented pattern for detecting revoked sessions in rules. | 0 (same document) | Immediate. Also cuts off a stolen admin token. | The admin must sign in again after any revoke. Whether `auth_time` is exposed to Firestore rules must be verified on the controlled project; the emulator's unsigned tokens cannot prove it. |
| D. `admins/{uid}` allow-list | A separate collection checked by `isAdmin()` | +1 per admin request | Immediate; separate audit trail | More reads and more rule expressions; another collection to back up |
| E. Server-side checks | Cloud Functions or blocking functions | — | Strongest | Needs Blaze billing, which NFR-01 excludes |

**Recommendation: B, with C as an optional addition once `auth_time` is
verified.** B is immediate at no read cost and needs no new collection.
The rule change is small, but it runs on every admin path, so the headroom
gate (T14) must be re-measured. B and C change rules and data model, so
they need approval. If approved, the natural slot is Phase 08 with the
admin screens.

## 9. Security and privacy

- **No restricted data reaches reviewers through the portal.** No client
  can read `agentNotes`, and reviewer documents contain no restricted keys
  or text (T17). The strict client schemas would reject any unexpected
  field before it reaches the TanStack cache. The browser never requests
  the collection, and the built assets contain none of the 95 blocker
  texts (F-E21).
- **The repository is still public (ADR-004, LQ-09).** The same
  assessments are in the public repository, so this is not full blinding.
- **Nothing was published.** No statute file or research data is
  published, and Hosting is not configured (D1 open). The artifact holds
  agent notes, so it is written with mode `0600` and refused inside any
  Git work tree.
- **Operator commands are emulator-only.** `dataset import` and
  `dataset verify` refuse unless `FIRESTORE_EMULATOR_HOST` is set and the
  project ID starts with `demo-`.
- **Sign-out and account switching clear the new state.** The two reviewer
  listeners register with the session's `ListenerRegistry`, and the
  provider is keyed by UID. Sign-out still clears the query cache and
  terminates Firestore, whose cache stays memory-only (F-C4, F-E22).
- **Demo data is synthetic.** The accounts use `example.test` addresses,
  and the reviews are labelled as synthetic. The dataset is the research
  dataset already in the repository; no client documents were used.

## 10. Documentation updated

- `DATABASE_DESIGN.md`: corpus collections, dataset document as built,
  import protocol, indexes
- `ARCHITECTURE.md`: ADR-005 status, ADR-006 pointer to §8, ADR-011 §13.4
  as built, §15 measured values, R16 and R17
- `SECURITY.md`: S24 to S26
- `TEST_PLAN.md`: Phase 06 run
- `IMPLEMENTATION_PLAN.md`: phase status
- `REPOSITORY_LAYOUT.md`: `scripts/prepare/` and `scripts/src/dataset/`
- `LEGAL_OPEN_QUESTIONS.md`: LQ-11 (background fact labels)

Markdown lint: `npx markdownlint-cli2` with the repository configuration
over the eight changed documents: 0 issues.

## 11. Decisions needed

| ID | Decision | Owner |
| --- | --- | --- |
| Phase 06 | Approve Phase 06 | Praveen |
| §8 | Adopt option B (and later C) for immediate admin revocation, in Phase 08 | Praveen |
| LQ-11 | Show `BG-` claim labels as plain labels in the workspace | Research lead |
| D1 | Still open; the corpus stays in Firestore until it is decided | Research lead |
| Push | Push the local commits to PR #27 | Praveen |
