# Legal QA review portal: test plan

| Field | Value |
| --- | --- |
| Status | POC-A and POC-B passed. Phase 04 added 49 frontend tests, and Phase 05 added 32 Vitest and 11 Playwright tests for authentication and authorisation: 212 of 212 and 16 of 16 pass (`PHASE_05_REPORT.md` §4). The remaining §7 tests arrive with their pages. |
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
| T14 | Limits and cost | 0, 1, 28 and 56 citations; 20 missing entries; maximum lengths; count `get` calls and reads and writes per action | Allowed at 56 citations; read and write counts recorded for the `ARCHITECTURE.md` §15 model | §8 gate items 2 and 5, NFR-11 |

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
| 06 | Import reruns idempotently; version B leaves A reproducible; count and hash checks. Done: T16, T17, F-I2, F-E17 to F-E24 (`PHASE_06_REPORT.md` §5) | Data migration |
| 07 | Autosave: failed save not shown as saved; reload and second-device recovery; navigation during save; stale-evidence guard | Reliability |
| 08 | Admin assignment, progress reconciliation, export manifest checksums | Domain logic |
| 09 | Playwright flows; axe checks and manual keyboard review (WCAG 2.2 AA target, NFR-07); browsers and versions recorded (NFR-08); performance under 10 Mbps / 100 ms (NFR-05); bundle and secret scan; CSP | User flows, UI quality, Security |
| 10 | Rules deployment test in a controlled project; real Google sign-in smoke test; restore drill | Operations |

## 7. Frontend test plan (Phases 04–09)

Designed in Phase 03 from `UI_UX_SPECIFICATION.md`. Nothing here exists yet.

Test infrastructure:

- The Firestore and Auth emulators. The Auth emulator provides fake Google
  sign-in.
- The same synthetic fixtures as POC-A and POC-B.
- Playwright on Chromium, Firefox and WebKit.
- `@axe-core/playwright` for automated accessibility checks.

### 7.1 Unit tests (Vitest, no browser)

| ID | Subject | Cases | AC and SRS |
| --- | --- | --- | --- |
| U-U1 | Autosave scheduler (`lib/autosave.ts`, fake timers) | 2s debounce; at least 15s between automatic saves; immediate flush on blur, navigation, Save and submit; no save while clean; backoff 2/4/8/16/30s | P06-5, D3, NFR-06 |
| U-U2 | `useReviewEditor` reducer | Every SV state transition; "Saved" only on acknowledgement; failure never reported as saved | P06-5, P06-6, NFR-04 |
| U-U3 | Conflict detection | Newer revision while dirty gives SV-5; while clean, the base updates silently; Keep mine writes latest+1; Use latest discards local edits | P06-9, FR-036 |
| U-U4 | Validation integration | Each VAL-01 to VAL-06 message maps to the right focus target and inline marker | P06-7, FR-032 |
| U-U5 | Submit idempotency | A retry after a lost acknowledgement is resolved as success when the stored revision matches | P06-8, FR-034 |
| U-U6 | Error mapping (`lib/errors.ts`) | Each Firebase code gives the specified UI state | ST-A/ST-D, NFR-13 |
| U-U7 | Evidence highlight and stale-request guard | Unique match, repeated match, absent match; a late response from an earlier citation is ignored | P07-3, P07-5, FR-022, FR-024 |
| U-U8 | Guide text | `contract` guide v1 equals the legacy `index.html` `#guide` text | P10-1, FR-014 |
| U-U9 | Font assets | SHA-256 of the copied WOFF2 and OFL files equal the values in `DESIGN_SYSTEM.md` §5 | DESIGN_SYSTEM §5 |
| U-U10 | Style lint | No shadcn token classes, bare `rounded` or default palette colours in `components/` | DESIGN_SYSTEM §4, §6.2 |

### 7.2 Component tests (Testing Library and axe)

| ID | Subject | Cases |
| --- | --- | --- |
| U-C1 | Button | Variants; `loading` keeps focus and sets `aria-busy`; disabled styling |
| U-C2 | Field controls | Label association; error with icon and `aria-describedby`; `aria-invalid` |
| U-C3 | Dialog and Sheet | Focus trap, Escape, focus return to the opener |
| U-C4 | Label ToggleGroup | `aria-pressed`; pressing the chosen label clears it; check icon present when selected |
| U-C5 | SaveStatus | Each state's icon and text; polite announcement only on change |
| U-C6 | StatusChip | All tones carry an icon and text |

### 7.3 End-to-end flows (Playwright with emulators)

| ID | Flow | AC and SRS |
| --- | --- | --- |
| U-E1 | Anonymous visitor: landing renders with no Firestore request; protected routes redirect to sign-in | P01-1, FR-001 |
| U-E2 | Sign-in, cancel and pop-up-blocked paths; `next` restricted to portal paths | P02-1–P02-4, FR-002 |
| U-E3 | Pending user, then admin approval: the page moves live to the dashboard; suspension makes an open workspace read-only | P03-2, ST-A3, FR-003, FR-004 |
| U-E4 | Full review: edit all fields, reload, recover the draft; submit with each verdict path; read-only after submit | P06-4, P06-8, P08-2, FR-030–FR-035 |
| U-E5 | Each VAL-01 to VAL-06 failure path shows the legacy message and focus | P06-7, FR-032 |
| U-E6 | Two tabs editing one review: conflict shown and resolved both ways; no silent loss | P06-9, FR-036 |
| U-E7 | Account A signs out, account B signs in on the same browser: none of A's queue, drafts or notes visible | P11-1, FR-005 |
| U-E8 | Offline during editing: SV-4, recovery on reconnect, no false "Saved" | ST-D4, NFR-04 |
| U-E9 | Navigation, sign-out and tab close with unsaved changes | P06-10, FR-038 |
| U-E10 | Evidence: open source, amendments, principal Act, failed load and Retry, Back restores focus; `?source=` survives reload | P07-1–P07-7, FR-020–FR-024 |
| U-E11 | Admin: approve with reviewer ID, assign by pasted IDs (duplicates skipped), revoke keeps the draft, counts reconcile | P12–P14, FR-040, FR-041 |
| U-E12 | Reviewer cannot reach admin routes; no agent assessments anywhere in the DOM or network responses | P12-4, P06-12, FR-025 |

### 7.4 Read budget

U-R1 (NFR-11): the repository layer counts reads and writes in test builds.
A scripted reviewer session (sign-in, dashboard, 5 questions with 20 saves
each, 1 submit) must stay within the ADR-011 §13.5 estimate, plus 20%.
Revisiting a question must cost no extra read.

### 7.5 Accessibility and compatibility (Phase 09)

| ID | Check |
| --- | --- |
| U-A1 | axe: zero serious or critical violations on every page and on states ST-A1–A6, ST-D1–D6 and SV-0–SV-6 |
| U-A2 | Keyboard-only walkthrough of F1–F7, including F6 pane switching and shortcuts, with no keyboard traps |
| U-A3 | Reflow at 320 CSS px and text at 200%; reduced motion honoured |
| U-A4 | Screen reader spot checks (NVDA with Firefox, VoiceOver with Safari): workspace landmarks, label toggles, save status announcements |
| U-A5 | Browser matrix (current Chrome, Firefox, Edge; narrow mobile) with versions recorded (NFR-08) |

### 7.6 Phase 03 regression run (2026-12-06)

No code changed in Phase 03. The full POC-A and POC-B suite was re-run to
confirm the baseline:

| Check | Result |
| --- | --- |
| `npm run typecheck` | Clean |
| `npm test` (emulator) | 131 of 131 passed in 9 files |
| T5 parity | 1,000 fixtures, 0 mismatches |
| T14 worst-case headroom | 29% (gate: at least 20%) |

### 7.7 Phase 06 run (2026-12-06)

| Suite | Result |
| --- | --- |
| Vitest, all projects with the emulators | 280 of 280 (212 existing, 68 new) |
| Playwright, Chromium against the production build | 24 of 24 (16 existing, 8 new) |
| Rules headroom (T14) | Worst case 29% |
| Legacy parity (T11) | 0 mismatches in 1,000 fixtures |

U-R1 (read budget) is partly met by F-I2, which measures the dashboard
session. The save and submit part follows in Phase 07. Test IDs and SRS
mapping: `PHASE_06_REPORT.md` §5.

### 7.8 Phase 07 run (2026-12-06)

| Suite | Result |
| --- | --- |
| Vitest, all projects with the emulators | 362 of 362 (280 existing, 82 new; one existing ST-A6 guard test rewritten for the new read-only behaviour) |
| Playwright, Chromium against the production build | 34 of 34 (24 existing, 10 new) |
| Workspace specs repeated | 3 consecutive runs, 27 of 27 |
| Rules headroom (T14), option B included | Worst case 29% (unchanged); admin assign 81% |
| Legacy parity (T11) | 0 mismatches in 1,000 fixtures |

New suites: T18 (option B), T19 (workspace contract), F-U6 (review
editor), F-U7 (unsaved-work registry), F-C5 (workspace), F-I3 (review
writes against the rules), F-E25 and F-E26 to F-E34. U-R1 (read budget)
is now covered for save and submit by F-I3. Test IDs and SRS mapping:
`PHASE_07_REPORT.md` §5.

### 7.9 Phase 08 run (2026-12-06)

| Suite | Result |
| --- | --- |
| Vitest, all projects with the emulators | 447 of 447 (362 existing, 85 new) |
| Playwright, Chromium against the production build | 41 of 41 (34 existing, 7 new), three consecutive full runs |
| Rules headroom (T14) | Worst case 29% (unchanged); admin approve 80%, admin revoke 90%, admin assign 81% |

New suites: T19 administration rules, C-A1 to C-A5 (admin contract),
F-U8 (admin model), F-U9 (unsaved-text copy), F-U10 (reviewer own
export), F-C6 (admin pages), F-C7 (access cleanup), F-I4 (admin backend
against the rules, with read and write counts) and F-E35 to F-E41 (admin
end-to-end, including suspension with unsaved text and the self-export).
U-E11 and U-E12 are covered by F-E35 to F-E39 and the existing F-E11.
Test IDs and SRS mapping: `PHASE_08_REPORT.md` §5.

### 7.10 Phase 09 run (2026-12-06)

Results and per-browser status are in `PHASE_09_REPORT.md` §7. New
tests: T20 (relink, 9), rules tests for relinked accounts and assignment
placement, F-U11 (search parameter updates), F-U12 (held drafts), F-U13
(module load retry), F-U14 (admin failure messages), F-C8 (session ended),
F-C5 additions (queue rail, landmarks, late evidence answer), and F-E42 to
F-E45 (headers, CSP, four viewports, failed module download). Playwright
now has Chromium, Firefox and WebKit projects; WebKit runs in CI only,
because it needs system libraries not installed on the development
machine. U-A2 (keyboard walkthrough) and U-A4 (screen readers) remain
manual checks that have not been done.
