# Phase 08 report: administration and research exports

| Field | Value |
| --- | --- |
| Date | 2026-12-06 |
| Branch | `feature/legal-annotation-portal` (local commits; not pushed) |
| Scope | Admin overview, reviewer approval and suspension, assignment creation and revocation, progress, dataset versions, audit history, research exports as the operator CLI (D11), reviewer self-export, and the handling of unsaved text when access ends. Emulators only; no real Firebase project. |
| Result | 447 of 447 Vitest tests (362 existing, 85 new) and 41 of 41 Playwright tests (34 existing, 7 new), three consecutive full runs. All quality gates pass. |
| Local review | Portal `http://127.0.0.1:5180/`, Auth emulator on 9099 and Firestore on 8080, seeded with the real dataset and synthetic accounts and assignments (§7) |

## 1. Summary

Admins can now run the review from the portal. They approve applicants
with a pseudonymous reviewer ID, suspend and reactivate reviewers with a
recorded reason, assign questions by pasting IDs or picking from the list,
revoke assignments, follow progress per reviewer and per question, inspect
the imported dataset versions, and read the audit history. Every change is
one batch with its audit event, and the rules check both.

Research exports stay the operator CLI (D11). The Exports page shows the
command for the chosen dataset and what it will write. Reviewers can
download their own submitted reviews from History, as JSON and CSV equal
byte for byte to the CLI output for that reviewer.

Losing access while a question is open was investigated and changed. When
an assignment is revoked or an account suspended, the question, facts,
claims, citations, question list and statute text leave the page and the
browser's caches. The reviewer keeps their own fields, read-only, and a
plain-text copy of anything unsaved. Nothing more is written.

Everything stays `status: "unverified"`. No legal content, evaluation rule
or research label was added. LQ-11, D1 and the other open decisions stay
open.

## 2. What was built

| # | Requirement (Phase 08 prompt) | Implementation | SRS, AC or spec |
| --- | --- | --- | --- |
| 1 | Admin overview with real research statistics | `/admin`: tiles for active assignments, submitted reviews, drafts, no review yet, revoked assignments and pending approvals; a table by reviewer (status, active assignments, submitted, drafts, last activity, link to their assignments); question coverage on demand, 50 per page. All counts are Firestore `count()` aggregations, refreshed on demand. | FR-041, P12-1 to P12-5 |
| 2 | Reviewer management, approval and suspension | `/admin/reviewers`: Pending, Active and Suspended tabs with counts and search. Approve suggests the next free pseudonym (highest R number plus 1, gaps never reused) and checks it is unused. Suspend needs a reason (at most 500 characters). Reactivate. The admin's own account and operator-managed admin accounts show no actions. | FR-003, FR-004, FR-046, P13-1 to P13-4 |
| 3 | Assignment creation, management and revocation | `/admin/assignments`: choose a dataset and an active reviewer, paste question IDs (or pick them), check, preview (new, already assigned, revoked earlier, unknown, duplicates in the paste), then assign one batch per question with progress, Stop and a summary. Current assignments list with revoke and confirmation. | FR-040, FR-046, P14-1 to P14-4 |
| 4 | Reviewer progress monitoring | The overview table, and per-reviewer current assignments with review state on the assignments page | FR-041 |
| 5 | Dataset version inspection | `/admin/datasets` (new P16): state, guideline version, corpus source, counts, artifact hashes and import time, as imported. Read-only. | FR-044, FR-045 |
| 6 | Administrative audit history | `/admin/audit` (new P17): newest first, 50 per page, filtered by action; account changes show the status before and after and the reason | FR-046 |
| 7 | Research exports per D11 (CLI only) | `/admin/exports`: the command for the chosen dataset, the counts it will export, the files it writes and the safety rules (outside Git, empty directory, mode 0600). No browser export for admins. | FR-042, FR-043, P15 |
| 8 | Reviewer self-export | `/history`, "Download my submitted reviews": JSON and CSV of the reviewer's own submitted reviews on active assignments, built in the browser with the same `contract` functions as the CLI | P09-3, FR-042 |

### Security and integrity requirements

| Requirement | How it is met | Evidence |
| --- | --- | --- |
| Admin claim and `adminRole` both required | Unchanged option B `isAdmin()`; every admin page and query goes through it. Rights ending closes the pages and drops admin data from memory. | T18, T19, F-C7, F-E39 |
| Immediate revocation preserved | Unchanged. Admin revocation also revokes refresh tokens, so a reload signs the former admin out. | T18, F-E25, F-E39 |
| No self-approval or escalation | Rules: no admin change to their own document or to an `adminRole` account; status can only become `active` or `suspended` and must change; `adminRole` stays outside every client write | T19 |
| Unique pseudonyms | New `reviewerIds/{id}` registry, created in the approval batch, create-only. Two concurrent approvals with one pseudonym: exactly one succeeds. | T19, F-I4 |
| Privileged operations audited | Account changes, assignments and revocations each need their deterministic audit event in the same batch. Account events carry `detail {from, to, reason?}`, checked against the user document before and after. Events are append-only. | T19 |
| Partial failures | Assignment runs are sequential, one batch per question, so a failure leaves earlier ones complete. A refused write is re-read from the server and reported as skipped when it was already done (by another admin or an earlier run). The summary lists assigned, skipped and failed items. Account changes re-read the account first and refuse a stale change. | F-C6, F-I4 |
| Duplicates and concurrent admin actions | Deterministic keys; concurrent assign, revoke and approval tested; a revoked assignment cannot be assigned again (LQ-07) | T19, F-I4 |
| Transaction and rule limits | Lookups stay within 10 per document and 20 per batch; expression headroom at least 29% (worst case unchanged, §5) | T14 |
| Reviewer identities and agent assessments | Admin pages show no agent assessments or research status. Exports and the self-export carry pseudonyms only. | F-E35, F-U10, scripts export tests |
| Original records and submitted reviews unchanged | No admin write path to `datasets/**` or to reviews; revocation keeps the review | T19 |

## 3. Unsaved content when access ends

The prompt asked to investigate this and to keep unsaved input where that
is safe. Before this phase, a revoked or suspended reviewer with unsaved
text kept the whole workspace on screen, read-only, including the
question, facts and statute text already loaded. That kept their text but
also kept restricted research content visible and in memory after access
ended.

Chosen behaviour (SECURITY.md S30, UI_UX ST-A3 and ST-A6):

- The workspace stops requesting the question and shows a reduced view:
  a banner, "Your review of {question ID}", the reviewer's own fields
  read-only, and Submit disabled.
- When something was not saved, a read-only text box holds everything the
  reviewer entered as plain text, with "Copy unsaved changes". The text is
  kept only on that page; leaving asks for confirmation.
- `AccessCleanup` removes the question document from the cache on
  revocation, every cached query on suspension, and every admin query
  when admin rights end.
- The editor locks, so no save or submission is attempted. The rules
  refuse them anyway.

The end-to-end test of a suspension found a case the component tests had
missed. If the reviewer was offline when the suspension landed, the
assignment listener is refused on reconnect. The assignment guard then
replaced the workspace with an error page, which unmounted the editor and
lost the text. An open question now stays mounted in that case and shows
the reduced view ("Your access to this question could not be confirmed").
Covered by F-C5, a guard test and F-E38.

Limitation: the copy box is the only place the unsaved text survives. If
the reviewer closes the tab without copying it, the text is gone, as it
would be for any unsaved form. Nothing is written to local storage, on
purpose (FR-005, shared computers).

## 4. Findings and fixes during the phase

| Finding | Effect | Fix | Test |
| --- | --- | --- | --- |
| Lost access kept restricted content on screen and in memory | A suspended or revoked reviewer could still read the question and statute text already loaded | Reduced view and `AccessCleanup` (§3) | F-C5, F-C7, F-E38 |
| Suspension while offline unmounted the workspace on reconnect | Unsaved text lost | Keep an open question mounted when the assignment listener is refused | F-C5, guards, F-E38 |
| `AccessCleanup` treated "profile loading" as "not active" | Caches cleared during sign-in | Clear only when the loaded profile is not active | F-C7 |
| Pseudonym uniqueness was a client check only | Two admins could approve two accounts with one ID | `reviewerIds/` registry enforced by the rules | T19 |
| Export command block scrolled sideways without keyboard access (axe `scrollable-region-focusable`) | Keyboard users could not read the whole command | The block wraps | F-E40 |

Observed, not changed: axe's experimental rule
`label-content-name-mismatch` flags the header wordmark link (accessible
name "Draftly Research home", visible text "Draftly" and "Research"). It
is outside the WCAG tag set the existing accessibility tests gate on, and
the header is part of the original design, so it was left for Phase 09.

## 5. Quality gates

| Gate | Result |
| --- | --- |
| Vitest (rules, contract, scripts, frontend, frontend-emulator) | 447 of 447 pass (362 existing, 85 new); log `reports/raw/phase08-vitest.log` |
| Playwright (Chromium, production build, emulators) | 41 of 41 pass (34 existing, 7 new) in each of three consecutive full runs; logs `reports/raw/phase08-e2e-run1.log` to `run3.log` |
| Rules headroom (T14) | Calibration 83 padding expressions. Admin assign 81%, admin approve (new) 80%, admin revoke (new) 90%, submit create 45%, submit update 29% (worst case, unchanged), draft save 42%. Gate 20%. Log `reports/raw/phase08-headroom.log`. |
| Lint, format, typecheck | Pass; log `reports/raw/phase08-static.log` |
| Dependency gate | 28 advisories, all in the reviewed allowlist; no new dependency |
| Production build | Pass. Admin code is lazy and never downloaded by reviewers: layout 3.1 kB, pages 4.3 to 14.1 kB each (assignments largest, 4.6 kB gzipped), Firestore admin backend 7.3 kB. History grew to 11.5 kB with the self-export. Log `reports/raw/phase08-build.log`. |
| Markdown lint | 0 issues over the nine changed documents (`npx markdownlint-cli2`, repository configuration). Existing issues in the unchanged `SRS.md` and `CLAUDE_PHASE_02_PROMPT.md` were left alone. |
| Dark Walnut | `git grep` finds no Dark Walnut reference on the branch; the frontend uses the original design tokens and layout |

### Reads and writes (F-I4, emulator)

| Operation | Measured |
| --- | --- |
| Overview refresh | 5 + 4 per reviewer aggregation reads: 21 for the demo's 4 reviewers |
| Question coverage, one page of 50 | 150 reads (50 questions plus 100 counts) |
| Approve an account | 3 writes (user, registry, audit) |
| Assign one question | 2 writes (assignment, audit) |
| Revoke one assignment | 2 writes (assignment, audit) |

Firestore bills an aggregation as one read per 1,000 index entries
matched, at least one per query. The emulator cannot show billing; these
figures are to be confirmed on the controlled project.

### New tests

| ID | File | What it proves | SRS |
| --- | --- | --- | --- |
| T19 (administration) | `firebase/tests/administration.test.ts` (22) | Approval with registry and audit detail; missing or foreign claims refused; concurrent same-pseudonym approvals (one wins); self-change and admin-account protection; status must change; audit detail validated and append-only; concurrent and repeated assign and revoke; no re-assign after revocation; reviews kept and not editable by admins; `count()` for admins only; no frozen-data writes | FR-003, FR-004, FR-040, FR-046 |
| T14 | `firebase/tests/headroom.test.ts` (+2) | Approve and revoke batches within the expression budget | SRS 8 |
| C-A1 to C-A5 | `contract/test/admin.test.ts` (11) | Audit schemas and IDs, pseudonym suggestion and normalisation, question ID parsing | FR-040, FR-046 |
| F-U8 | `lib/admin/model.test.ts` (10) | Derived totals, tabs, actions per account, preview summary, sequential runner with stop, audit descriptions | FR-041 |
| F-U9 | `features/annotation/model/unsaved-text.test.ts` (2) | Plain-text copy of unsaved input | ST-A3 |
| F-U10 | `lib/reviewer-data/own-export.test.ts` (3) | Self-export equals `exportV1` and `toCsv`; only own submitted reviews on active assignments | P09-3, FR-042 |
| F-C6 | `features/admin/admin-pages.test.tsx` (14) | Each admin page against a fake backend: counts, approval dialog, suspension reason, assignment preview and run, revoke confirmation, audit filter, exports page | P12 to P17 |
| F-C7 | `app/access-cleanup.test.tsx` (4) | Caches dropped on revocation, suspension and admin loss | S30 |
| F-C5 | `workspace-page.test.tsx` (+4) | Reduced view for revocation, suspension, refused listener; no writes | ST-A3, ST-A6 |
| F-C1 | `app/guards.test.tsx` (+1) | Refused assignment listener keeps the open question, locked | S30 |
| F-I4 | `lib/firestore/admin.integration.test.ts` (12) | Real admin backend against the rules: counts reconcile with the demo plan, reads and writes measured, approval, duplicates, stale changes, assign and revoke with skips | FR-040, FR-041, NFR-11 |
| F-E35 to F-E41 | `e2e/admin.spec.ts` (7) | Overview counts; approval to reviewer home; assign and revoke with audit; suspension during a session with unsaved text; admin revocation on a sub-page; axe on six admin pages; self-export equals the CLI files | FR-003, FR-004, FR-040 to FR-042, FR-046, NFR-07 |

Existing tests changed: none removed. The Phase 07 admin home
(`admin-home.tsx`) was replaced by the overview; F-E11 and F-E25 still
find the "Administration" heading. The demo seed gained one pending
applicant, so totals that count accounts derive from the seed.

## 6. Not built, open items and risks

- **`relink` script** (ARCHITECTURE.md recovery runbook, planned for
  Phase 08 in the implementation plan, not in the Phase 08 prompt). Not
  built. When it is, it must move the `reviewerIds/` registry entry with
  the pseudonym, through the Admin SDK.
- **Self-export leaves out submitted reviews whose assignment was later
  revoked.** The rules deny the question document after revocation, so the
  browser cannot rebuild those rows. The operator export still includes
  them.
- **Composite indexes** in `firebase/firestore.indexes.json` are unverified:
  the emulator does not require them. To be checked when deployed (Phase
  10).
- **"No review yet"** replaces the specified "Not started" tile, because
  `count()` over all assignments cannot exclude revoked ones without more
  queries. The tile's hint says so.
- **Read costs** are emulator measurements of request counts, not billing.
- Decisions still open: LQ-11, D1, D9, D10, LQ-02, LQ-06, LQ-08. D11 is
  now decided (CLI only).
- **Dark Walnut.** The separate worktree
  `/home/praveen/personal/draftly-research-dark-walnut` and branch
  `ui/dark-walnut-theme` still exist locally. Nothing on this branch refers
  to them. They were left in place; removing them needs your go-ahead.

## 7. Local demo

The emulators and the dev server are running. To start them again from
`qa/portal`:

```bash
export PATH="$HOME/.local/opt/node24/bin:$HOME/.local/opt/jre21/bin:$PATH" JAVA_HOME="$HOME/.local/opt/jre21"
npm run emulators      # terminal 1
npm run demo:seed      # terminal 2: accounts, dataset, synthetic assignments and reviews
npm run dev            # http://127.0.0.1:5180/
```

The questions are the real research questions, all `unverified`. Accounts,
assignments, drafts and submissions are synthetic.

| Account | What to look at |
| --- | --- |
| `admin@example.test` | All admin pages. Overview: 19 active assignments, 3 submitted, 3 drafts, 1 revoked, 1 pending approval. |
| `applicant@example.test` | Pending applicant: approve as R04 on Reviewers, then sign in as them |
| `reviewer.one@example.test` (R01) | 10 assignments; History has the self-export (3 submitted reviews) |
| `reviewer.two@example.test` (R02) | 6 assignments; use for assigning, revoking and suspending |
| `suspended.reviewer@example.test` (R03) | Suspended; reactivate from Reviewers |

Things to try:

- **Approve.** Reviewers, Pending, Approve the applicant. The suggested
  ID is R04; the audit history shows the change.
- **Assign and revoke.** Assignments, choose R02, paste
  `M001-Q01 M002-Q03 M999-Q99`, Check, Assign. Then revoke one.
- **Suspend during a review.** Sign in as R02 in a second browser
  profile, open a question and type, then suspend R02 as the admin. The
  reviewer's page drops the question and keeps the typed text for copying.
- **Self-export.** As R01, History, "Download my submitted reviews".
- **Exports.** Run the command shown on the Exports page with
  `--project demo-draftly-portal` and an empty directory outside Git.

`npm run demo:seed` restores the demo state after any of these.
