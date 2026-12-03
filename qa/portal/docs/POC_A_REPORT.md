# POC-A report: Firestore Security Rules feasibility

| Field | Value |
| --- | --- |
| Date | 2026-12-04 |
| Branch | `feature/legal-annotation-portal` (local only) |
| Scope | Phase 02 POC-A: Firestore Security Rules in the local emulator with synthetic data. No frontend, no cloud project, no billing. |
| Result | 85 of 85 tests passed; typecheck clean |
| Verdict | Feasible on Firebase Spark, subject to the conditions in §2 |

## 1. Summary

The Firestore rules engine enforces the full v1 annotation contract at the
database boundary, without Cloud Functions or paid services, in the local
emulator. That contract covers:

- all six legacy submission rules (VAL-01 to VAL-06)
- the structural safeguards
- role and assignment isolation
- blinding of agent assessments
- atomic, audited, immutable submissions
- optimistic concurrency

The six legacy rules were checked against the legacy validator itself:
1,000 seeded fixtures with 0 to 56 citations went through
`qa/application/review.js` and through real Firestore writes. They gave
0 disagreements (182 valid, 818 invalid).

The cost stays within Firestore's documented limits. Evaluation cost does
not grow with the number of citations. The most expensive request leaves
29% of the 1,000-expression budget unused, which clears the 20% gate set
for this POC but is not a wide margin.

No requirement was weakened to fit Firebase. Two representation choices
make loop-free rules possible, and neither changes legal meaning:
`blankSuggestions` (D4), and missing authorities stored as an ordered ID
list plus two maps. Both are reversible on export.

## 2. Verdict and conditions

Firebase Spark can meet the SRS contract securely. Supabase is not needed.
The recommendation to approve ADR-001 comes with these conditions:

1. **Production check before the pilot (R10).** Run this same suite
   against rules deployed to a controlled test project before real reviewers
   sign in. The emulator is the same rules language and enforces the same
   limits, but it is not production.
2. **POC-B (T12, T13).** Import, v1 export fidelity, backup and restore
   scripts are not built yet. Export fidelity is part of SRS §8 gate item 4.
3. **Open decisions that block later phases but not this verdict:**
   - D1: publication rights for the static corpus
   - D9: CSV row order
   - D10: brand-asset permission
   - LQ-06: agent-note release
   - LQ-08: privacy
   - OQ-02: project ownership

## 3. Environment and reproduction

| Item | Value |
| --- | --- |
| OS | Ubuntu 26.04 LTS, x86_64 |
| Node.js / npm | 24.23.0 / 11.21.3 (user-level, `~/.local/opt/node24`) |
| Java | Temurin JRE 21.0.13.1 (user-level, `~/.local/opt/jre21`) |
| Firestore emulator | From `firebase-tools` 15.37.0, project `demo-draftly-portal` |
| Test stack | `@firebase/rules-unit-testing` 6.0.0, `firebase` 13.4.0, `vitest` 5.1.1, `typescript` 6.0.3 |

```bash
cd qa/portal
export PATH="$HOME/.local/opt/node24/bin:$HOME/.local/opt/jre21/bin:$PATH" JAVA_HOME="$HOME/.local/opt/jre21"
npm ci
npm run typecheck
npm run test:rules
```

The `demo-` project ID keeps the emulator off every real Firebase service.
Raw evidence from the run (Vitest JSON and the console log) is written to
`qa/portal/reports/raw/`, which Git ignores.

## 4. Results

| Test ID | Area | Tests | Result | Main SRS IDs |
| --- | --- | --- | --- | --- |
| T1 | Access and roles, privilege escalation, audited admin actions | 13 | Passed | FR-001–FR-004, FR-040, FR-046 |
| T2 | Cross-reviewer isolation, scoped queries, assignment bypass | 5 | Passed | FR-010, FR-016, FR-035, FR-041 |
| T3 | Agent-note blinding, immutable research records | 8 | Passed | FR-025, FR-037, FR-044, FR-045 |
| T4 | VAL-01 to VAL-06, each with positive controls; zero citations; LQ-03 | 9 | Passed | FR-032, VAL-01–VAL-06 |
| T5 | Parity with legacy `review.js`, 1,000 fixtures | 1 | Passed, 0 mismatches | FR-032, NFR-09 |
| T6 | Whitespace and Unicode parity with JavaScript `trim()` | 5 | Passed | VAL-02–VAL-05, FR-030 |
| T7 | Unexpected fields, types, nested data, unknown citation IDs, D2 boundaries | 11 | Passed | FR-031, FR-032, D2 |
| T8 | Atomic, audited, idempotent submission; concurrent submits; forged timestamps and actors | 10 | Passed | FR-034, FR-035, FR-046, NFR-04 |
| T9 | Immutability after submission (owner and admin) | 4 | Passed | FR-035, FR-046 |
| T10 | Optimistic concurrency and immutable identity fields | 4 | Passed | FR-035, FR-036 |
| T11 | Version binding, revoked assignment, suspended reviewer | 3 | Passed | FR-004, FR-034, FR-045 |
| T14 | 56 citations, maximum sizes, cost and headroom | 12 | Passed | SRS §8, NFR-05, NFR-06, NFR-11 |
| T12, T13 | Export fidelity, backup and restore | 0 | Not run (POC-B) | FR-042, FR-043, NFR-10 |

Every test is listed with its result in Appendix A.

### 4.1 Rule-evaluation limits

Firestore allows at most 1,000 expressions per request, 10 lookups per
document request and 20 per batch.

The emulator enforces these limits:

- A probe with 11 `get()` calls was denied.
- A padding rule was denied once it passed about 1,000 expressions.

Headroom was measured by appending calibrated padding to the real rules and
finding the largest padding each maximum-size valid request still accepts:

| Scenario | Maximum padding | Headroom |
| --- | --- | --- |
| Calibration (padding only) | 91 | 100% |
| Submit, create path: Approve, 56 labels, 10,000-character note | 41 | 45% |
| Submit, update path: Needs changes, 56 suggestions, 20 missing, maximum text | 26 | 29% |
| Draft save, maximum size | 38 | 42% |

Rule cost is flat in the citation count. The coverage-node count for a
submission was 1,818 with 3 citations and 1,818 with 56. Coverage nodes are
a different unit from counted expressions (about 1.6 nodes per expression
in calibration); `limits.test.ts` reports them for information only.

Lookups, counted from the rules:

- A review write uses at most 3 per document and 5 per batch.
- An admin assignment uses 5 per document and at most 8 per batch.

### 4.2 Size

A maximum-size review (D2) is 111,996 bytes of JSON with ASCII text, and
about 340 KB if every character took 3 bytes. That is well under the
1 MiB document limit.

## 5. Findings made during the POC

| # | Finding | Effect on the design |
| --- | --- | --- |
| F1 | Rules `List.join` silently converts ints, floats, booleans and nulls to strings | A join is not a type check. Added a type-strict `join`/`split` round trip, verified in the emulator. |
| F2 | Rules `String.size()` counts UTF-16 code units | D2 limits are stated in UTF-16 units, so they match JavaScript `.length` exactly |
| F3 | RE2 `\s` is ASCII-only; JavaScript `trim()` also strips NBSP, U+FEFF, U+2028, U+3000 and others | Rules use an explicit class; T6 tests every code point in the set, plus four that `trim()` keeps |
| F4 | The emulator enforces the expression limit, and coverage counts overstate it | Headroom is measured by padding, not by coverage counts |
| F5 | The rules compiler rejects very deep single expressions ("too complex") | Long checks must stay split into functions |
| F6 | Firestore itself rejects nested arrays before rules run | Not a rules concern; the test was removed with a note |
| F7 | `@firebase/rules-unit-testing` 6 requires Node 24.12 or later | Node 24 is required, not just preferred |

## 6. Failures during development, and how they were resolved

The rule logic was not changed to make a test pass. All failures came from
the harness or from a wrong assumption in a test:

1. **Helper bug.** The `read()` test helper discarded its result, because
   `withSecurityRulesDisabled` returns `void`. Fixed in the helper.
2. **Unsupported fixture.** A fixture used a nested array, which Firestore
   rejects outright (F6). Removed.
3. **Wrong question ID.** A size test wrote suggestions keyed to another
   question's citations, and the rules correctly denied it. Fixed in the
   test.
4. **Wrong limit unit.** The first limits test compared coverage counts
   with the 1,000 limit (F4). It was replaced by the padding measurement in
   `headroom.test.ts`.
5. **Padded setup.** The headroom setup first created drafts under padded
   rules. It now seeds drafts with rules disabled.

Before the first run, a review of the rules found and fixed three gaps:

- `idList` relied on `join` (F1).
- Admin audit events did not prove the change happened in the same batch.
- `lastQuestion` fields lacked string checks.

## 7. Limitations

- **Emulator, not production.** The rules engine and limits behave the same
  as far as these tests show, but production billing, quota exhaustion
  behaviour (R1) and expression accounting (R10) are not observable locally.
- **Authentication.** Tokens are minted by the test harness. Real Google
  sign-in, token refresh and claim propagation were not tested. A client
  cannot forge custom claims in production, because Firebase Authentication
  signs them.
- **Concurrency.** The emulator is a single process. The two-tab tests show
  that the rules reject stale revisions; they do not show multi-region
  timing behaviour.
- **Not covered:** frontend behaviour, autosave (D3), export fidelity,
  backup, performance (NFR-05), accessibility and indexes. Those belong to
  POC-B and later phases.
- **Dev dependencies.** `npm audit` reports 6 high and 14 moderate
  advisories in dev-only tooling (R11). Nothing here ships to users.

## 8. Documents updated with this POC

| Document | Change |
| --- | --- |
| `ARCHITECTURE.md` | Statuses after review; ADR-003 evidence; ADR-008 as built; new ADR-009 (frontend stack) and ADR-010 (draftly-platform design system); risks R10–R12 |
| `DATABASE_DESIGN.md` | `blankSuggestions` (D4), `statusRevision`, audit IDs, D2 justification and units, export semantics and the D9 ordering question |
| `SECURITY.md` | Rules as implemented and verified rules-language behaviour |
| `TEST_PLAN.md` | POC-A results and reproduction commands |
| `IMPLEMENTATION_PLAN.md` | Installed toolchain, pins, POC-A files, revised roadmap status |
| `LEGAL_OPEN_QUESTIONS.md` | D1–D4 decisions recorded; D8 updated; new D9 (CSV row order) and D10 (brand assets) |
| `REPOSITORY_LAYOUT.md` | Accepted layout with the frontend structure |

`SRS.md` and `CLAUDE_PHASE_02_PROMPT.md` are unchanged. markdownlint
reports pre-existing issues in `SRS.md` (heading spacing, table pipe
style) and one double blank line in `CLAUDE_PHASE_02_PROMPT.md`. They were
left as supplied.

## Appendix A. Test results and requirement mapping

Generated from the Vitest JSON report of the run on 2026-12-04 (`reports/raw/poc-a-vitest.json`).

| Test ID | SRS and decision IDs | File | Test | Result |
| --- | --- | --- | --- | --- |
| T1 | FR-001, FR-003 | `access.test.ts` | anon: cannot read dataset, question, assignments or reviews | passed |
| T1 | FR-001, FR-003 | `access.test.ts` | unregistered: cannot read dataset, question, assignments or reviews | passed |
| T1 | FR-001, FR-003 | `access.test.ts` | pending: cannot read dataset, question, assignments or reviews | passed |
| T1 | FR-001, FR-003 | `access.test.ts` | suspended: cannot read dataset, question, assignments or reviews | passed |
| T1 | FR-001, FR-003 | `access.test.ts` | suspendedAdmin: cannot read dataset, question, assignments or reviews | passed |
| T1 | FR-003 | `access.test.ts` | pending and suspended users with an assignment still cannot read the question or write a review | passed |
| T1 | FR-002, FR-003 | `access.test.ts` | a new user may create only their own pending account with their token email | passed |
| T1 | FR-004 | `access.test.ts` | privilege escalation: reviewer cannot change own status, reviewer ID, revision or add fields | passed |
| T1 | FR-004, FR-040 | `access.test.ts` | privilege escalation: reviewer cannot assign themselves a question | passed |
| T1 | FR-004, FR-046 | `access.test.ts` | admin approves a pending user only with an audit event in the same batch | passed |
| T1 | FR-004 | `access.test.ts` | a suspended admin (claim still present) has no admin rights | passed |
| T1 | FR-040, FR-046 | `access.test.ts` | admin assignment requires matching citation IDs, an active dataset and user, and an audit event | passed |
| T1 | FR-046 | `access.test.ts` | audit events cannot be read by reviewers, edited or deleted | passed |
| T2 | FR-010 | `access.test.ts` | reviewer reads own assignment and question; never another reviewer's | passed |
| T2 | FR-010 | `access.test.ts` | list queries must be scoped to the caller | passed |
| T2 | FR-010, FR-035 | `access.test.ts` | reviewer cannot read or write another reviewer's review | passed |
| T2 | FR-016 | `access.test.ts` | assignment bypass: no review without an assignment, none on a revoked one | passed |
| T2 | FR-041 | `access.test.ts` | admin can read progress data; reviewers cannot query other users | passed |
| T3 | FR-025, FR-037 | `access.test.ts` | anon: agent notes cannot be read or listed | passed |
| T3 | FR-025, FR-037 | `access.test.ts` | pending: agent notes cannot be read or listed | passed |
| T3 | FR-025, FR-037 | `access.test.ts` | a: agent notes cannot be read or listed | passed |
| T3 | FR-025, FR-037 | `access.test.ts` | b: agent notes cannot be read or listed | passed |
| T3 | FR-025, FR-037 | `access.test.ts` | admin: agent notes cannot be read or listed | passed |
| T3 | FR-025 | `access.test.ts` | agent notes cannot be read even after the reviewer submits | passed |
| T3 | FR-044, FR-045 | `access.test.ts` | a: frozen datasets, questions and agent notes are immutable from clients | passed |
| T3 | FR-044, FR-045 | `access.test.ts` | admin: frozen datasets, questions and agent notes are immutable from clients | passed |
| T4 | VAL-01, FR-032 | `validation.test.ts` | verdict and statutesOnly required and enumerated | passed |
| T4 | VAL-02, FR-032 | `validation.test.ts` | Needs changes needs a non-blank note or any non-blank suggestion | passed |
| T4 | VAL-03, FR-032 | `validation.test.ts` | Unsure needs a non-blank note; a suggestion alone is not enough | passed |
| T4 | VAL-04, FR-032 | `validation.test.ts` | each citation needs a label, or (not Approve) its own non-blank suggestion | passed |
| T4 | VAL-05, FR-032 | `validation.test.ts` | every missing authority needs a non-blank reason; citation may be blank | passed |
| T4 | VAL-06, FR-032 | `validation.test.ts` | Approve cannot carry any missing authority | passed |
| T4 | VAL-04, FR-032 | `validation.test.ts` | zero-citation question: Approve with no labels is valid | passed |
| T4 | LQ-03 | `validation.test.ts` | Approve with statutesOnly No is allowed (no invented legal condition) | passed |
| T4 | FR-032 | `validation.test.ts` | a fully labelled approval for 3 citations is accepted (control for every denial above) | passed |
| T5 | FR-032, NFR-09, VAL-01..06 | `parity.test.ts` | 1000 seeded fixtures (seed 20261204) agree | passed |
| T6 | VAL-03 | `validation.test.ts` | whitespace-only notes are blank for every JS whitespace code point | passed |
| T6 | VAL-03 | `validation.test.ts` | code points JS trim() keeps count as content | passed |
| T6 | VAL-02, VAL-05 | `validation.test.ts` | mixed whitespace in suggestions and missing reasons | passed |
| T6 | FR-030 | `validation.test.ts` | Sinhala, Tamil, emoji and RTL text round-trip as review content | passed |
| T6 | FR-032 | `validation.test.ts` | direct attack: whitespace-only text placed in the non-blank suggestions map is rejected | passed |
| T7 | FR-032 | `validation.test.ts` | drafts may be incomplete but stay structurally valid | passed |
| T7 | FR-032 | `validation.test.ts` | unexpected top-level fields and missing required fields are rejected | passed |
| T7 | FR-032 | `validation.test.ts` | unknown citation IDs and invalid label values are rejected | passed |
| T7 | FR-032 | `validation.test.ts` | invalid field types are rejected | passed |
| T7 | FR-032 | `validation.test.ts` | malformed nested data is rejected | passed |
| T7 | FR-031 | `validation.test.ts` | missing-authority ordering and ID integrity | passed |
| T7 | FR-032 | `validation.test.ts` | delimiter characters U+001E/U+001F inside text are rejected | passed |
| T7 | D2 | `validation.test.ts` | note length boundary 10,000 / 10,001 UTF-16 units | passed |
| T7 | D2 | `validation.test.ts` | suggestions joined length boundary 60,000 / 60,001 | passed |
| T7 | D2 | `validation.test.ts` | missing authorities count boundary 20 / 21 | passed |
| T7 | D2 | `validation.test.ts` | reasons + citations joined length boundary 40,000 / 40,001 | passed |
| T8 | FR-034, FR-046 | `submission.test.ts` | draft -> submitted with audit in one batch; server time recorded | passed |
| T8 | FR-034 | `submission.test.ts` | assigned -> submitted directly (no prior draft) is allowed | passed |
| T8 | FR-046 | `submission.test.ts` | submission without the audit event is rejected and nothing is written | passed |
| T8 | FR-046 | `submission.test.ts` | audit event without a submission is rejected (no partial write) | passed |
| T8 | FR-034, NFR-04 | `submission.test.ts` | an invalid submission leaves neither review state change nor audit | passed |
| T8 | FR-034 | `submission.test.ts` | retrying a submit after success is rejected; the stored submission is unchanged | passed |
| T8 | FR-034 | `submission.test.ts` | two concurrent submits from two tabs: exactly one succeeds | passed |
| T8 | FR-034 | `submission.test.ts` | client-supplied timestamps are rejected | passed |
| T8 | FR-046 | `submission.test.ts` | the audit actor and target cannot be forged | passed |
| T8 | FR-035 | `submission.test.ts` | reviewer B cannot submit, or create an audit event, for reviewer A | passed |
| T9 | FR-035 | `submission.test.ts` | owner cannot edit, roll back, or delete a submitted review | passed |
| T9 | FR-035 | `submission.test.ts` | admin cannot edit or delete a submitted review | passed |
| T9 | FR-035, FR-046 | `submission.test.ts` | the submit audit event cannot be deleted or rewritten | passed |
| T9 | SRS-6 | `submission.test.ts` | revoking the assignment keeps the submitted review | passed |
| T10 | FR-036 | `submission.test.ts` | stale revision is rejected; the latest acknowledged state survives | passed |
| T10 | FR-036 | `submission.test.ts` | revision must advance by exactly one | passed |
| T10 | FR-036 | `submission.test.ts` | concurrent draft saves with the same base: exactly one wins | passed |
| T10 | FR-035 | `submission.test.ts` | immutable identity fields cannot change on a draft update | passed |
| T11 | FR-034, FR-045 | `submission.test.ts` | review must carry the assignment dataset and guideline version | passed |
| T11 | FR-034 | `submission.test.ts` | writes stop once the assignment is revoked | passed |
| T11 | FR-004 | `submission.test.ts` | writes stop once the reviewer is suspended | passed |
| T14 | SRS-8 | `headroom.test.ts` | calibration: padding alone on an empty rule | passed |
| T14 | SRS-8, NFR-11 | `headroom.test.ts` | headroom: submit (create path) Approve, 56 labels, max text | passed |
| T14 | SRS-8, NFR-11 | `headroom.test.ts` | headroom: submit (update path) Needs changes, 56 sugg., 20 missing | passed |
| T14 | SRS-8, NFR-11 | `headroom.test.ts` | headroom: draft save, max size | passed |
| T14 | FR-032, SRS-8 | `limits.test.ts` | maximum-size approval with 56 citations is accepted | passed |
| T14 | VAL-04, VAL-05 | `limits.test.ts` | maximum Needs changes with 56 citation suggestions, 0 labels, 20 missing | passed |
| T14 | VAL-04 | `limits.test.ts` | 56 citations with exactly one unlabelled citation is rejected | passed |
| T14 | VAL-05 | `limits.test.ts` | 20 missing authorities with one blank reason at the end is rejected | passed |
| T14 | NFR-11 | `limits.test.ts` | evaluation cost does not grow with citation count | passed |
| T14 | NFR-06, NFR-11 | `limits.test.ts` | draft create and save cost | passed |
| T14 | NFR-05, NFR-11 | `limits.test.ts` | read cost: queue query and question read | passed |
| T14 | SRS-8 | `limits.test.ts` | document size stays far below 1 MiB at the D2 maximum | passed |
