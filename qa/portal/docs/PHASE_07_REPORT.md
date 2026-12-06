# Phase 07 report: lawyer annotation workspace

| Field | Value |
| --- | --- |
| Date | 2026-12-06 |
| Branch | `feature/legal-annotation-portal` (local commits; not pushed) |
| Scope | The review workspace (queue, question, IRAC answer, claims, citations, statute viewer, missing authorities, decision, guide, history), autosave and conflict handling, atomic submission, option B for immediate admin revocation. Emulators only; no real Firebase project. |
| Result | 362 of 362 Vitest tests (280 existing, 82 new) and 34 of 34 Playwright tests (24 existing, 10 new). All quality gates pass. |
| Local review | Portal `http://127.0.0.1:5180/`, Auth emulator on 9099 and Firestore on 8080, seeded with the real dataset and synthetic assignments (§6) |

## 1. Summary

Reviewers can now do the whole legacy review in the portal: read the
scenario, question and added facts, check each claim against its cited
provision, label citations, suggest changes, add missing authorities,
answer the statutory-sufficiency question, choose a verdict and submit.
The six legacy rules (VAL-01 to VAL-06) give the legacy messages in the
browser and are enforced again by the Firestore rules.

Work is saved automatically (2 s after the last edit, at most once every
15 s) and on blur, navigation, Save and Ctrl/Cmd+S. The status says
"Saved" or "Submitted" only after the server has acknowledged the write.
A save from another tab or device is never overwritten silently: the
reviewer sees "Changed elsewhere" and chooses Compare, Use latest or Keep
mine. Submission is one atomic batch (review plus audit event). If its
acknowledgement is lost, the editor checks the server instead of
submitting twice. Submitted reviews are read-only, in the UI and in the
rules.

Admin rights now end at the next request after revocation (option B):
the rules need both the operator-set claim and the operator-set
`adminRole` field, and no client can write that field.

Everything stays `status: "unverified"`. Nothing in this phase adds,
edits or assesses legal content. `BG-` labels are shown as the original
labels, and LQ-11 stays open.

## 2. What was built

| # | Requirement (Phase 07 prompt) | Implementation | SRS, AC or spec |
| --- | --- | --- | --- |
| 1 | Assigned-question navigation, search, filter, progress | Left pane `QueuePanel`: the dashboard's queue model (`lib/reviewer-data/queue.ts`, moved, not copied), search, "Show" filter, "n / m submitted" progress, current question marked `aria-current`. Toolbar: Previous, "Question i of n", Next; Alt+↑/↓. Each move saves first. | FR-010, FR-011, P06-1 |
| 2 | Original scenario, question and added facts | `QuestionPanel`: scenario (h1), question, added facts with their IDs, exactly as imported | FR-012, P06-2 |
| 3 | IRAC answer with section-level suggestions | Issue, Rule, Application, Conclusion (h3), each with "Suggest a change" (legacy `suggestions.issue` and so on) | FR-030, FR-031 |
| 4 | Claim-to-citation navigation | "Claims and citations (n)": each claim lists its citations as buttons; one opens that provision with the section heading focused, and `?source=` and `&cite=` keep it across reload and Back | FR-020, P07-1 |
| 5 | Citation labels and per-citation suggestions | Right pane `CitationList`: Essential, Supporting, Not needed as toggle buttons (pressing again clears, as in the legacy page); per-citation suggestion; VAL-04 marks unlabelled citations | FR-030, FR-031, VAL-04 |
| 6 | Statute viewer | `SourceViewer`: the cited section with the pinpoint highlighted (`<mark>`, exact substring only), edition and publisher, "Open source" link to the original, the Act's contents, recorded amendments with navigation to the target, linked sections, "Open principal Act", and warnings for consolidated editions ("This edition does not establish the wording in force on …") and for subsection pinpoints | FR-021 to FR-023, P07-2 to P07-5 |
| 7 | Missing authorities | Add, edit and remove entries (citation if known, what it supports); VAL-05 and VAL-06 | FR-032 |
| 8 | Statutory sufficiency | "Can statutes alone answer the question?" Yes / No / Unsure (legacy values) | FR-032, VAL-01 |
| 9 | Verdict and notes | Verdict select; "Suggestion or unresolved issue" shown as in the legacy page | FR-032, VAL-01 to VAL-03 |
| 10 | Guidelines and review instructions | `contract/src/guide.ts` holds the legacy `#guide` text word for word (version 1); "How to review" dialog in the workspace, `/guide` printable page, keyboard shortcuts dialog | FR-037, P10-1 |
| 11 | Submitted-review history, read-only | `/history`: All, Drafts, Submitted, No longer assigned; dataset selector; Open for active assignments; read-only view for revoked ones. Submitted reviews open locked in the workspace. | FR-035, FR-038, P09 |

### State, persistence and integrity

| Requirement | How it is met | Evidence |
| --- | --- | --- |
| Reducer architecture, shared contract | `ReviewEditor` (`features/annotation/model/review-editor.ts`), a plain model read with `useSyncExternalStore`, no React or Firebase inside. Validation comes from `contract` (`validationProblem`); nothing is reimplemented. | F-U6 (26), T19 |
| 2 s debounce, 15 s minimum, explicit save, retries | `lib/autosave.ts`; retry after 2, 4, 8, 16 s, then every 30 s, for transient errors only | F-U6, F-E26 |
| Unsaved-change protection | Router blocker flushes before navigation and asks if it fails; `beforeunload` warning; sign-out flushes (10 s limit) and asks; a suspension keeps the page on screen while text is unsaved | F-U7, F-C5, F-E26, F-E31 |
| Offline and connection failures | "Offline: not saved" and a banner; the save is queued and sent when the connection returns; "Not saved. Retrying" with a countdown and "Retry now" | F-U6, F-C5, F-E29, F-E31 |
| Concurrent changes and revision conflicts | Every save writes `revision + 1`; the rules refuse anything else. A newer revision while the reviewer has edits enters "Changed elsewhere"; Compare shows both versions field by field. | F-U6, F-I3, F-E29 |
| Revoked assignments | The open question turns read-only at once and keeps unsaved text visible; writes are refused by the rules; a fresh visit is denied | F-U6, F-I3, F-E30 |
| No leakage across accounts | Editors are keyed by account and question. Sign-out disposes them and terminates Firestore, which drops any queued write, before the next account signs in. | F-E31, F-C4 |
| Atomic, idempotent, rules-enforced submission | One batch: review plus `audit/submit__{aid}`; the rules check VAL-01 to VAL-06, size limits, revision and the audit event together. Lost acknowledgement: server read decides. | T4–T11, F-U6, F-I3, F-E28 |
| Never "saved" before acknowledgement | The status reads the editor's acknowledged base only | F-U6, F-C5 |
| Original records immutable | No client write path to `datasets/**`; the workspace only reads them | T2, T3, T17 |
| Agent assessments inaccessible | Unchanged; the workspace requests no `agentNotes` | T17, F-E21 |
| Export compatibility | A review submitted through the real UI is exported by the operator script with the legacy key order, and the CSV equals legacy `toCsv()` byte for byte | F-I3, F-E28 |

### Option B: immediate admin revocation

| Requirement | How it is met | Evidence |
| --- | --- | --- |
| Claim and current `adminRole` both required | `isAdmin()` = `isActive()` and the claim and `get(users/{uid}).data.adminRole == true` | T18 |
| Clients cannot change their own admin authorization | `adminRole` is outside the owner's allowed update keys (`lastQuestion` only) and outside `adminUpdateOk`. Create, self-update, stale-admin, full-admin and role-only attempts are all denied. | T18 |
| Grant and revoke fail securely | Grant: claim, then a transaction that re-checks the account and writes the field plus audit; on failure the claim is rolled back and the command fails with `GRANT_INCOMPLETE`. Revoke: field removal and audit first (ends access), then claim removal, then refresh-token revocation; every step is attempted and failures end with `REVOKE_INCOMPLETE` stating whether access has ended. | `scripts/test/accounts.test.ts` (partial-failure cases) |
| Stale tokens, direct SDK access, escalation, immediate revocation | A stale claim without the field is denied on every admin path; a role-only user without the claim is denied; revocation takes effect on the next request; the UI closes admin pages without a focus event | T18, F-E25, guard tests |
| Extra read cost | 0 by Firebase's documented billing: the rule reads the same `users` document `isActive()` already reads, and a document read more than once in one request is billed once. The emulator cannot show billing; to be confirmed on the controlled project. | §7 |
| Rules headroom at least 20% | Worst case 29% (submit, update path), unchanged; admin assign 81% | §5 |

### Not built in this phase

- **Own export for reviewers (P09-3, a P1 item).** Exports remain the
  operator CLI (D11).
- **The 56 px collapsed queue rail at 1040–1279 px.** That width uses a
  toolbar "Questions" button that opens the list as a drawer, as on
  narrow screens.
- **The question text in the history view of a revoked assignment.**
  The rules deny the question once the assignment is revoked, so the
  read-only view shows the review only.
- **Session expiry while editing** shows the message and keeps the text,
  but there is no in-place re-authentication.

## 3. Research integrity

- **Six rules.** `contract` `validationProblem()` returns the rule, the
  legacy message and the fields in visual order, and the workspace moves
  focus to the first one. `validation()` still returns the legacy string,
  so the legacy parity test (T11) is unchanged. The rules enforce the same
  logic (POC-A) and refused every invalid review in F-I3 even with the
  client check bypassed.
- **Original records.** Nothing writes to `datasets/**`. The `BG-` labels
  appear as written, with the screen-reader text "background fact label,
  no separate record". No record, category or meaning was added (LQ-11
  stays open).
- **Corpus.** Still Firestore documents (D1 open). The viewer shows
  provenance from the imported metadata only and warns when an edition
  cannot establish the wording in force on the question's date.
- **Legacy export.** Proven for a review submitted through the real UI
  (F-E28) and through the editor (F-I3).

## 4. Findings and fixes during the phase

| Finding | Effect | Fix | Test |
| --- | --- | --- | --- |
| A flush did not cancel a pending automatic save | A refused save could be sent a second time | `startSave` cancels the timer first | F-U6 |
| Sign-out while offline with unsaved work waited for an acknowledgement that cannot come | The Sign out button appeared to do nothing | `flush()` reports false at once when offline (the save stays queued); `flushAll` gives up after 10 s, then asks | F-U6, F-U7, F-E31 |
| The six-rule message was a plain string | Focus could not go to the field at fault | `validationProblem()` in `contract`, with `validation()` unchanged | T19, F-C5 |

## 5. Quality gates

| Gate | Result |
| --- | --- |
| Vitest (rules, contract, scripts, frontend, frontend-emulator) | 362 of 362 pass (280 existing, 82 new); log `reports/raw/phase07-run.log`, JSON `reports/raw/phase07-vitest.json` (not committed) |
| Playwright (Chromium, production build, emulators) | 34 of 34 pass (24 existing, 10 new); log `reports/raw/phase07-e2e.log` |
| Workspace specs repeated | `workspace.spec.ts` three consecutive runs: 27 of 27; log `reports/raw/phase07-e2e-workspace-x3.log` |
| Legacy parity (T11) | Unchanged: 0 mismatches in 1,000 generated fixtures |
| Rules headroom (T14) | Calibration 83 padding expressions. Admin assign with option B 81%; submit create 45%; submit update 29% (worst case, unchanged); draft save 42%. Gate 20%. Log `reports/raw/phase07-headroom.log`. |
| Lint, format, typecheck | Pass |
| Dependency gate | 28 advisories, all in the reviewed allowlist; none new; no new dependency |
| Production build | Pass. The workspace is a 54.7 kB lazy chunk (16.6 kB gzipped); history 6.4 kB; guide 1.2 kB plus 2.9 kB shared guide content. Log `reports/raw/phase07-build.log`. |
| Markdown lint | 0 issues over the eight changed documents (`npx markdownlint-cli2`, repository configuration) |

### New tests

| ID | File | What it proves | SRS |
| --- | --- | --- | --- |
| T18 | `firebase/tests/admin-role.test.ts` (17) | Option B: admin paths need claim and field; stale admin, role-only and reviewer denied; immediate revocation; revoked admin keeps reviewer rights; no client can write `adminRole` | FR-004, NFR-02 |
| T18 (scripts) | `scripts/test/accounts.test.ts` (+3, 2 changed) | Grant sets the field; stale token denied at once; grant rolls back on transaction failure; revoke reports and still ends access when the claim or batch step fails | FR-004 |
| T19 | `contract/test/workspace-contract.test.ts`, `evidence.test.ts` | Rule, message and fields for every rule; stored review schema and limits; guide text equals legacy; highlight ranges, edition and amendment helpers | FR-032, FR-037, FR-021 |
| F-U6 | `features/annotation/model/review-editor.test.ts` (26) | Autosave timing, flushes, one write in flight, retries and refusals, offline, conflicts and both resolutions, remote adoption, submit (including lost acknowledgement), locks, size limits | FR-033 to FR-036 |
| F-U7 | `app/unsaved-work.test.ts` (3) | Registry flushes only dirty editors; failure; 10 s limit | 3.4 |
| F-C5 | `features/annotation/workspace-page.test.tsx` (12) | Content and `BG-` labels; labelling and suggestions; save status and retry; each rule's message and focus; submit dialog; read-only after submit; conflict compare and Use latest; source viewer with highlight, edition and warnings; narrow layout | P06 to P08 |
| F-C1 | `app/guards.test.tsx` (changed, +cases) | Option B roles; revoked-while-open stays read-only | ST-A6 |
| F-I3 | `lib/firestore/review-writes.integration.test.ts` (7) | Real writer and editor against the rules: measured session, immutability, the six rules at the trusted boundary, a second session and Keep mine, idempotent submission, revocation while editing, export compatibility | FR-032 to FR-036, FR-042, NFR-11 |
| F-E25 | `e2e/auth.spec.ts` (+1) | Revoking admin closes admin pages at once | FR-004 |
| F-E26 to F-E34 | `e2e/workspace.spec.ts` (9) | Annotate, autosave, reload; rule messages and focus; submit, read-only, export; two sessions; revocation while editing; account switch with a pending offline save; evidence navigation and highlight; axe on four workspace states; narrow layout | FR-005, FR-020 to FR-042, NFR-07, NFR-08 |

Existing tests changed:

- **F-E19, F-E21 and F-E24.** They open the real workspace instead of the
  Phase 06 preview, so the page heading is now "Scenario".
- **F-C1, ST-A6.** "Revoking the assignment while the question is open
  sends the reviewer to /denied" became "stays on the page, read-only".
  Phase 07 changes this behaviour on purpose, so unsaved text is not lost.
- **T13 backup count.** It now derives the expected `users` count from
  the shared seed, which gained the two option B test users.

## 6. Local demo

The emulators and the dev server are running. To start them again from
`qa/portal`:

```bash
export PATH="$HOME/.local/opt/node24/bin:$HOME/.local/opt/jre21/bin:$PATH" JAVA_HOME="$HOME/.local/opt/jre21"
npm run emulators      # terminal 1
npm run demo:seed      # terminal 2: accounts, dataset, synthetic assignments and reviews
npm run dev            # http://127.0.0.1:5180/
```

The questions are the real research questions, all `unverified`. The
assignments, drafts and submissions are synthetic.

| Account | What to look at |
| --- | --- |
| `reviewer.one@example.test` (R01) | 10 assignments: 5 not started, 2 drafts, 3 submitted (read-only) |
| `reviewer.two@example.test` (R02) | 6 assignments, one draft; for a second session or an account switch |
| `admin@example.test` | Admin home (claim and `adminRole`) |
| `suspended.reviewer@example.test` | Access paused |

Things to try:

- **Review a question.** As R01, open M047-Q01. Label citations, open a
  provision from a claim, add a suggestion, then submit; try submitting
  with gaps to see each rule's message.
- **Two tabs.** Open the same question in two windows (sign in to the
  same account in each), edit both, and save one: the other shows
  "Changed elsewhere".
- **Offline.** In the browser's developer tools, go offline and type: the
  status says "Offline: not saved" until the connection returns.
- **Revoke admin rights.** Signed in as the admin, run
  `FIREBASE_AUTH_EMULATOR_HOST=127.0.0.1:9099 FIRESTORE_EMULATOR_HOST=127.0.0.1:8080 npm run ops -- admin revoke --project demo-draftly-portal --email admin@example.test`.
  The admin pages close without a reload. `admin grant` restores them.
- **Revoke an assignment while it is open.** As R01, open M091-Q01 and
  type something, then stand in for an admin (assignment screens are
  Phase 08) through the emulator REST API:

  ```bash
  curl -s -X PATCH -H "Authorization: Bearer owner" -H "Content-Type: application/json" \
    "http://127.0.0.1:8080/v1/projects/demo-draftly-portal/databases/(default)/documents/assignments/sqa1-46b358e129bd-f119236b806f-g1__M091-Q01__demo-reviewer-1?updateMask.fieldPaths=active" \
    -d '{"fields":{"active":{"booleanValue":false}}}'
  ```

  The page turns read-only and keeps the text. `npm run demo:seed`
  restores the demo state.
- **History and guide.** "History" and "Guide" in the header.

## 7. Firestore reads and writes

Measured in F-I3 with the real repositories against the emulator: one
question opened for the first time, three saves, one submission.
Client-counted, with rule lookups added from the rules (not visible to the
client). The emulator does not report billing.

| Step | Client reads | Rule lookups | Writes |
| --- | --- | --- | --- |
| Open the question (first time) | 1 | 2 (`users`, assignment) | 0 |
| Record `lastQuestion` | 0 | 0 | 1 |
| Draft save (each) | 0 | 2 (`users`, assignment) | 1 |
| Own-write echoes on the reviews listener | 8 counted (upper bound) | 0 | 0 |
| Submission | 0 | about 4 (`users`, assignment, audit check, review check) | 2 (review, audit) |
| **Session: open, 3 saves, submit** | **9** | **about 12** | **6** |

The listener counts every snapshot that changes a document, including
the client's own echoes; Firestore bills server-delivered changes, so the
billed figure is likely lower (about one per acknowledged write). With the
D3 limits, an automatic save happens at most once every 15 s of editing.

The per-operation costs match the quota model (ARCHITECTURE §15): a
draft save is 2 rule lookups and 1 write, a submission about 4 lookups and
2 writes, `lastQuestion` 1 write. The model's daily totals (about 10,000
reads and 3,500 writes at 20 saves per question, up to about 28,000 and
12,500 under heavy editing) therefore still apply. They stay under the
50,000-read and 20,000-write daily quotas and need confirming on the
controlled project.

Option B adds no billed read by Firebase's documented rule (§2); the
emulator cannot confirm it.

## 8. Security and privacy

- **Rules remain the boundary.** Every guarantee in §2 is tested at the
  rules (T18, F-I3) as well as in the UI.
- **Admin rights.** Option B removes the hour-long stale-claim window
  (S22, S27).
- **Shared computers.** No review text or queued write crosses an account
  switch (F-E31, S29).
- **No new data exposure.** The workspace requests no `agentNotes`
  (F-E21), and the built assets contain no blocker text.
- **Nothing was published or deployed.** No real Firebase project, no
  billing, no push. Exports in tests go to temporary directories outside
  Git and are deleted.
- **Demo data is synthetic.** `example.test` accounts; synthetic reviews
  are labelled as such.

## 9. Documentation updated

- `ARCHITECTURE.md`: ADR-006 option B as built; §13.2 guards; §13.3 and
  §13.4 as built
- `SECURITY.md`: S22 updated; S27 to S29
- `DATABASE_DESIGN.md`: `users.adminRole`
- `TEST_PLAN.md`: §7.8 Phase 07 run
- `IMPLEMENTATION_PLAN.md`: Phase 06 approved; Phase 07 delivered
- `LEGAL_OPEN_QUESTIONS.md`: LQ-11 decision recorded, still open
- `REPOSITORY_LAYOUT.md`: workspace, model, history and guide folders

## 10. Limitations

- Billing figures (option B, rule lookups, listener echoes) are derived,
  not measured; the emulator does not bill.
- The suspension hold keeps the workspace on screen only when there is
  unsaved text; otherwise the access page appears at once.
- Statute provenance comes from the imported metadata. Where the corpus
  has no amendment text, the viewer says so.
- Accessibility is checked with axe and keyboard tests; a screen-reader
  walkthrough is Phase 09.

## 11. Decisions needed

| ID | Decision | Owner |
| --- | --- | --- |
| Phase 07 | Approve Phase 07, including option B as built | Praveen |
| LQ-11 | Whether `BG-` labels become structured records | Research team (Himath) |
| D1 | Still open; the corpus stays in Firestore | Research lead |
| Push | Push the local commits to PR #27 | Praveen |
