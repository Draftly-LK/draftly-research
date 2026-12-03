# Legal QA review portal: test plan

| Field | Value |
| --- | --- |
| Status | POC-A and POC-B executed 2026-12-04: T1–T14 passed, 131 of 131 tests in one run (`POC_B_REPORT.md`). |
| Date | 2026-12-04 |
| Principle | Software is treated as not working until a test shows otherwise. Unexecuted tests are never reported as passed. |

## 1. Test levels

| Level | Tool | Phase | Purpose |
| --- | --- | --- | --- |
| Logic model | Python (stdlib) | 02, done | Check the loop-free validation formulation against legacy semantics |
| Rules | `@firebase/rules-unit-testing` with Vitest and the Firestore emulator | 02 POC-A, done | Allow and deny for every actor, VAL rules, atomicity, limits |
| Parity | Vitest | 02 POC, then 04 | Same fixtures through legacy `review.js`, `contract`, and the rules |
| Unit | Vitest | 04+ | Contract, export, CSV, highlighting, autosave scheduler |
| Integration | Vitest with emulators | 05–08 | Import, export, backup and restore, admin flows |
| End to end | Playwright with emulators | 09 | User flows from SRS §10 |
| Manual | Real browsers; lawyer walkthrough | 09–11 | Real Google sign-in, accessibility, usability |

All automated tests use synthetic fixtures. No reviewer data and no real
Firebase project are used in Phase 02.

## 2. Checks already run (2026-12-04)

| Check | Command or method | Result |
| --- | --- | --- |
| Legacy bundle reproducibility | `build.build()` with `OUTPUT` set to a scratch directory, then `diff -rq` against `qa/application/dist` | Identical |
| SRS §2.1 inventory | Python over the rebuilt `questions.json` and `acts/*.json` | All figures match; corpus fingerprint and draft version match |
| Citation ID scope | Count of distinct IDs | 1,587 entries, 1,328 distinct, so keys must include the question |
| Real zero-citation questions | Count | 0 (zero-citation cases are synthetic only) |
| Loop-free VAL formulation | Python model: exact port of `validation()` against set algebra plus joined regex, 300,000 randomized cases, seed `20261204` | 0 disagreements |
| Whitespace class | Python: class compared with the ECMAScript trim set for U+0000 to U+FFFF | 0 disagreements; ASCII `\s` wrongly treats U+00A0 as non-blank |

The logic model is not evidence about the Firestore rules runtime. It was
a scratch script and is not in the repository. The POC-A parity test (T5)
replaces it with real Firestore writes.

POC-A results (2026-12-04, Firestore emulator from `firebase-tools`
15.37.0, Node 24.23.0, Temurin Java 21.0.13.1):

| Test file | Test IDs | Tests | Result |
| --- | --- | --- | --- |
| `firebase/tests/access.test.ts` | T1, T2, T3 | 26 | Passed |
| `firebase/tests/validation.test.ts` | T4, T6, T7 | 25 | Passed |
| `firebase/tests/parity.test.ts` | T5 | 1 (1,000 fixtures) | Passed: 182 valid, 818 invalid, 0 mismatches |
| `firebase/tests/submission.test.ts` | T8, T9, T10, T11 | 21 | Passed |
| `firebase/tests/limits.test.ts` | T14 | 8 | Passed |
| `firebase/tests/headroom.test.ts` | T14 | 4 | Passed: worst-case headroom 29% |

POC-B results (2026-12-04, same toolchain plus `firebase-admin` 14.5.1).
POC-A was re-run in the same run:

| Test file | Test IDs | Tests | Result |
| --- | --- | --- | --- |
| `contract/test/contract.test.ts` | T12, T5 | 10 | Passed: 3,000 storage round trips, 500 byte-identical CSVs, 5,000 validation-message matches |
| `scripts/test/export.test.ts` | T12 | 14 | Passed: v1 JSON and CSV equal to legacy `exportData()`/`toCsv()` |
| `scripts/test/backup.test.ts` | T13 | 22 | Passed: identical restore; 11 kinds of damaged or forged backup rejected before any write |
| POC-A files (above) | T1–T11, T14 | 85 | Passed again; T5 now also checks the contract package's messages |

Per-test results and measurements are in `POC_A_REPORT.md`.

## 3. Phase 02 POC matrix

Actors in every authorization test:

- anonymous
- pending
- suspended
- active A
- active B
- admin
- user with a forged custom claim, injected by the test harness

| ID | Area | Cases | Pass criterion | SRS |
| --- | --- | --- | --- | --- |
| T1 | Access and roles | Each actor: `get`, `list`, `create`, `update`, `delete` on every collection; self-approval; setting own `reviewerId`; suspended user with a valid token | Only the allowed cells in `SECURITY.md` §2 succeed | FR-001–FR-004, NFR-02 |
| T2 | Isolation | A reads or lists B's assignments and reviews; question read without an assignment; read after the assignment is revoked | All denied | FR-010, FR-016 |
| T3 | Blinding | Each actor reads `agentNotes`; question documents scanned for `agentLabel`, `reason`, `verifier`, `agentBlocker`, `block_reason` | All denied; no field names present | FR-025, FR-037 |
| T4 | VAL-01–06 negatives | Every fixture in SRS §5.2; Approve with a note but no label; Approve with one complete missing authority | Rejected by rules | FR-032 |
| T5 | Parity | 1,000 seeded fixtures (0–56 citations; POC-A); verdicts from `qa/application/review.js`, the `contract` package (exact message text, added in POC-B) and the rules. | All agree, except documented structural divergences | FR-032, NFR-09 |
| T6 | Whitespace | Note, suggestion and reason made of: ASCII space, tab and newline, U+00A0, U+FEFF, U+2028, U+3000, mixed; U+0085 and U+200B (not JS whitespace) | Rules match JS `trim()`; rules compile with the chosen escapes | VAL-02–05 |
| T7 | Structure and size | Unknown top-level key; label for a non-citation; suggestion for an unknown key; wrong types; nested maps in values; duplicate `missingOrder`; mismatch between order and maps; 21 missing entries; joined length over bound; separator characters inside values | Rejected | FR-032, §5.2 |
| T8 | Submission | Draft→submitted with audit in one batch; submit without audit; audit without submit; retry after commit; two concurrent submits; client `submittedAt` | Exactly one submitted state and one audit; the others denied; no partial write | FR-034, FR-046, NFR-04 |
| T9 | Immutability | Owner and admin update, delete, or set `state` back to draft after submit | Denied | FR-035 |
| T10 | Concurrency | Two clients write with the same base revision | Second denied; latest readable | FR-036 |
| T11 | Version binding | Review whose `datasetVersion` or `guidelineVersion` differs from the assignment; write after `active` is false | Denied | FR-034, FR-045 |
| T12 | Export fidelity | Reviews written through the client SDK under the rules, exported by the operator script, compared with legacy `exportData()`/`toCsv()` on the same reviews; storage round trips; formula-leading cells; Unicode; blank suggestions (D4); deterministic order (D9); drafts filter; v2 exact timestamps; pseudonyms only; output refusals | JSON semantically equal with legacy key order; CSV byte-equal to legacy `toCsv` of the same data and row-equal to legacy output | FR-042, FR-043, NFR-03, NFR-14 |
| T13 | Backup and restore | Encrypted backup of every document; restore into an empty emulator; independent hash comparison; rules checks after restore (isolation, immutability, blinding, int types); corrupted, truncated, header-modified, wrong-key, incomplete, duplicate, tampered, incompatible-version, broken-relationship and other-project backups; non-empty target; interrupted and resumed restore; guards (emulator only, demo- project, outside Git, key permissions, no overwrite); `git check-ignore` patterns; CLI | Identical documents, counts and hashes; every damaged input rejected before any write | NFR-10, NFR-02, NFR-03, FR-035, FR-045 |
| T14 | Limits and cost | 0, 1, 28 and 56 citations; 20 missing entries; maximum lengths; count `get` calls and reads and writes per action | Allowed at 56 citations; read and write counts recorded for the `ARCHITECTURE.md` §13 model | §8 gate items 2 and 5, NFR-11 |

Fixtures live in `qa/portal/firebase/tests/fixtures/`. Citation IDs use a
synthetic prefix such as `PROV-T001-001` so they cannot be confused with
real data.

T12 and T13 use the Admin SDK operator scripts in `qa/portal/scripts/`.
They form POC-B and ran after T1 to T11 (POC-A) passed.

## 4. POC commands (after approval and tool installation)

```bash
cd qa/portal
# Node 24 and Java 21 must be on PATH. On the development laptop they are user-level installs:
export PATH="$HOME/.local/opt/node24/bin:$HOME/.local/opt/jre21/bin:$PATH" JAVA_HOME="$HOME/.local/opt/jre21"
npm ci
npm run typecheck
npm test            # everything: rules (POC-A), contract, export, backup and restore (POC-B)
npm run test:unit   # contract tests only; no emulator needed
```

The `demo-` project ID makes the emulator refuse any connection to real
Firebase services.

## 5. Gate decision

The POC report lists each test ID with pass or fail, the
`firebase-tools` and Java versions, and the measured counts. Firebase is
selected only if T1 to T11 and T14 pass (`ARCHITECTURE.md` ADR-001).
Otherwise the same fixtures are run against the Supabase fallback.

## 6. Later phases (outline)

| Phase | Additional evidence | SRS §10 area |
| --- | --- | --- |
| 05 | Pending, active and suspended flows in the UI; account switch clears state | Authorization |
| 06 | Import reruns idempotently; version B leaves A reproducible; count and hash checks | Data migration |
| 07 | Autosave: failed save not shown as saved; reload and second-device recovery; navigation during save; stale-evidence guard | Reliability |
| 08 | Admin assignment, progress reconciliation, export manifest checksums | Domain logic |
| 09 | Playwright flows; axe checks and manual keyboard review (WCAG 2.2 AA target, NFR-07); browsers and versions recorded (NFR-08); performance under 10 Mbps / 100 ms (NFR-05); bundle and secret scan; CSP | User flows, UI quality, Security |
| 10 | Rules deployment test in a controlled project; real Google sign-in smoke test; restore drill | Operations |
