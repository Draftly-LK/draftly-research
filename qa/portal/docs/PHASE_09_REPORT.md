# Phase 09 report: quality assurance and production hardening

| Item | Value |
| --- | --- |
| Branch | `feature/legal-annotation-portal` (local commits, not pushed) |
| Date | 2026-12-06 |
| Environment | Local Firebase emulators only (project `demo-draftly-portal`). No Firebase cloud project exists. |
| Data | Synthetic demo accounts and the `sqa1` research dataset; no client files |
| Status | Delivered for review. All results are `status=unverified` research tooling, not legal advice. |

## 1. Executive summary

- The portal is technically ready for the Phase 10 controlled cloud
  verification. It is not ready for real reviewers or real data. That
  needs the Phase 10 checks and research-team decisions that are still
  open (privacy notice and retention, project owner, region, backup key
  custodian).
- Phase 09 built the remaining gaps: the `relink` operator command, the
  reviewer self-export for revoked assignments, the 56 px queue rail,
  keeping unsaved text across an unexpected end of session, Hosting
  security headers with a Content Security Policy, plain messages for
  failed downloads and quota errors, and a secret scan in CI.
- Testing found and fixed eight defects, including a phone-width layout
  overflow, two CSP violations caused by libraries, an endless loading
  screen when a module fails to download, duplicate landmark names, and
  the CI failure that left `main` red after PR #28 (fixed locally only).
- Gates: Vitest 480 of 480 (447 existing, 33 new); Playwright 45 of 45 in
  Chromium and 45 of 45 in Firefox (41 existing, 4 new); WebKit could not
  run on this machine; worst-case rules headroom 29%.
- Release blockers are listed in §11. None of them is a known defect in
  the code; they are cloud checks, approvals, manual accessibility checks
  and the unpushed CI fix.

## 2. Traceability matrix

Source of IDs: `SRS.md`. Status values: Complete (built and tested in the
emulator), Partial, Incomplete, Deferred, Blocked (external: needs a
decision or the cloud project). "Complete" never means verified on a real
Firebase project. Paths are relative to `qa/portal/`.

| ID | Requirement (short) | Priority | Status | Evidence | Notes |
| --- | --- | --- | --- | --- | --- |
| FR-001 | Public landing: purpose, approval, privacy notice, Google sign-in, no advice | P0 | Blocked (external) | F-E1 (`frontend/e2e/foundation.spec.ts`), F-C2 (`frontend/src/app/routes.test.tsx`), T1 (`firebase/tests/access.test.ts`) | Landing and anonymous denial tested. Privacy notice is a placeholder ("being prepared by the research lead", `landing-page.tsx`); UI_UX P01-4 says it blocks release until LQ-08. |
| FR-002 | Google sign-in via managed auth; immutable UID, server-side mapping | P0 | Complete | F-U3, F-I1, F-C1, F-E6 to F-E16, T1, T20 (`scripts/test/relink.test.ts`) | Account recovery `relink` built (Phase 09). Real Google OAuth, consent branding and authorised domains are Phase 10 checks. |
| FR-003 | Only approved active accounts access data; new accounts pending | P0 | Complete | T1 (`firebase/tests/access.test.ts`), T16 (`firebase/tests/corpus.test.ts`), F-I1, F-C1, F-E9 to F-E13, F-E38 | Enforced by rules against direct SDK calls. Rules deployment test still Phase 10. |
| FR-004 | Approval, suspension and role provisioning by admins/operators | P0 | Complete | T1, T15 and T18 (`scripts/test/accounts.test.ts`, `firebase/tests/admin-role.test.ts`), T19 (`firebase/tests/administration.test.ts`), F-E25, F-E36, F-E38, F-E39 | Option B makes admin revocation immediate at the rules. Forced sign-out via refresh-token revocation is not enforced by the Auth emulator; confirm on the controlled project (Phase 10). |
| FR-005 | Sign-out/account switch clears user state and caches | P0 | Complete | F-U2, F-U3, F-C4 (`frontend/src/app/data-cleanup.test.tsx`), F-I1, F-I2, F-E12, F-E22, F-E31, F-C7 | Session persistence is per tab (E1); revisit if pilot reviewers object. |
| FR-006 | Clear access-denied, session-expired, pending and auth-error states | P0 | Complete | F-C1, F-U3, F-C2, F-E15, F-E4, F-C8 (`session-ended.test.tsx`), F-U12 | ST-A5 built without the modal: sign-in page, unsaved text held in the tab for the same account (report §3). |
| FR-010 | Assigned queue: search, previous/next, pending/draft/submitted status | P0 | Complete | F-U5 (`frontend/src/features/dashboard/model.test.ts`), F-C3, F-C5, T2, T17, F-I2, F-E17 | Rules scope list queries to the caller's UID. |
| FR-011 | Progress for the reviewer's assigned version/batch | P0 | Complete | F-U5 (3/10 example), F-C3, F-E17 | Matches the SRS acceptance example. |
| FR-012 | Show question, scenario, reference date and added facts | P0 | Complete | T17 (`scripts/test/dataset.test.ts`, 144 questions byte for byte), F-C5 (`workspace-page.test.tsx`), F-E19 | `BG-` labels shown as plain labels per LQ-11 interim decision. |
| FR-013 | Display original IRAC answer, claims and citations unaltered | P0 | Complete | T17, F-C5 ("original research content"), T2/T3 (no client write to `datasets/**`) | n/a |
| FR-014 | Versioned annotation guide; printable guide (SHOULD) | P0 | Complete | T19 (`contract/test/workspace-contract.test.ts`, guide v1 equals legacy), T11 (guideline version binding) | `/guide` printable page exists (Phase 07); no test found that targets it directly. Guide text final only once LQ-01 is decided. |
| FR-015 | Responsive reading-first three-pane workspace, accessible navigation | P0 | Complete | F-C5 (narrow layouts, 56 px rail), F-E34, F-E44 (four viewports), F-E32 | Rail built. Verified in Chromium and Firefox; WebKit in CI only. |
| FR-016 | Resume last assignment; optional status filter | P1 | Complete | F-U5, F-C1 (`lastQuestion`, revoked and foreign URLs denied), F-C3, T2 | n/a |
| FR-020 | List cited provisions with excerpt; keep question-specific IDs | P0 | Complete | T17 (every claim citation resolves), F-C5, F-E33 | n/a |
| FR-021 | Open frozen section, source URL, edition/publisher, section selector | P0 | Complete | T16 (`firebase/tests/corpus.test.ts`), T17, F-C5, F-E33 | Corpus served from Firestore; static files wait on D1. |
| FR-022 | Exact unique excerpt highlighting; warn instead of guessing | P0 | Complete | T19 (`contract/test/evidence.test.ts` highlight rule), F-C5 (repeated excerpt not highlighted) | n/a |
| FR-023 | Amendments, linked instruments, unavailable-source and consolidated warnings | P0 | Complete | T19 (`contract/test/evidence.test.ts`), T17, F-C5, F-E33 | Where the corpus has no amendment text, the viewer says so (Phase 07 §10). |
| FR-024 | Recover from evidence load failure; no stale results | P0 | Complete | F-C5 (load failure; late answer for an earlier citation) | Stale-response test added (U-U7). |
| FR-025 | Agent assessments inaccessible before submission, not just hidden | P0 | Complete | T3 (`firebase/tests/access.test.ts`), T17 (no restricted keys in reviewer documents), T13, F-E21 (no `agentNotes` request, no blocker text in built assets) | Deployed-asset inspection is Phase 10. Portal blinding is not absolute: same data is in the public repo (LQ-09). |
| FR-030 | Capture verdict, sufficiency, note, labels, suggestions, missing authorities | P0 | Complete | T12 (`contract/test/contract.test.ts`, 3,000 round trips), T6, F-C5, F-I3, F-E26 | n/a |
| FR-031 | Suggestions per IRAC part and citation; edit missing authorities | P0 | Complete | F-C5, T7 (`firebase/tests/validation.test.ts`), F-E26 | n/a |
| FR-032 | Six rules in UI and at trusted boundary; enums, types, IDs | P0 | Complete | T4 to T7, T5 parity (1,000 fixtures, 0 mismatches), T19, F-U6, F-I3, F-E27 | Rules refused invalid reviews with the client check bypassed (F-I3). |
| FR-033 | Central autosave with saving/saved/error status, debounced | P0 | Complete | F-U6 (`review-editor.test.ts`), F-C5, F-I3, F-E26, F-E29 | D3 cadence (2 s debounce, 15 s minimum). |
| FR-034 | Explicit, atomic, server-timestamped, version-bound, idempotent submit | P0 | Complete | T8, T11 (`firebase/tests/submission.test.ts`), F-U6 (lost acknowledgement), F-I3, F-E28 | n/a |
| FR-035 | Submitted reviews locked against reviewer and admin edits | P0 | Complete | T9, T13 (after restore), T19 (admins cannot edit reviews), F-E28 | n/a |
| FR-036 | Prevent silent concurrent overwrites and stale-version submissions | P0 | Complete | T10, F-U6, F-I3, F-E29 | n/a |
| FR-037 | Post-submission agent notes only under approved protocol; default deny | P0 | Blocked (external) | T3 (agent notes denied for every actor) | Default deny verified. Release depends on LQ-06 (and D5). |
| FR-038 | Deliberate save/retry, own export, safe unsaved navigation/sign-out | P1 | Complete | F-U6, F-U7, F-C5, F-E26, F-E31, F-E38, F-U10, F-E41 | Self-export includes submitted reviews of revoked assignments when the assignment records its placement (from Phase 09). Older revoked ones are listed as left out. |
| FR-040 | Approve reviewers; assign by dataset version; keep audit history | P0 | Complete | T1, T19 (`firebase/tests/administration.test.ts`), C-A1 to C-A5, F-C6, F-I4, F-E36, F-E37 | Duplicate and concurrent assignment tested. Which questions to assign is LQ-02. |
| FR-041 | Progress by reviewer/batch/question; drafts vs submissions | P0 | Complete | F-I4 (`admin.integration.test.ts`, counts reconcile with demo plan), T19 (`count()` admin only), F-U8, F-E35 | "No review yet" tile replaces specified "Not started". Composite indexes unverified until Phase 10. |
| FR-042 | Canonical JSON/CSV export, provenance, pseudonyms, v1 compatible | P0 | Complete | T12 (`scripts/test/export.test.ts`, `contract/test/contract.test.ts`), F-I3, F-E28, F-U10, F-E41 | Research export is the operator CLI (D11). CSV row order follows D9, pending research-lead confirmation. |
| FR-043 | Drafts only on explicit authorized request, marked distinctly | P0 | Complete | T12 (`scripts/test/export.test.ts`, drafts excluded by default) | n/a |
| FR-044 | Versioned, repeatable import and verification from Python build | P0 | Complete | T17 (`scripts/test/dataset.test.ts`, 20 tests), Phase 06 §3 counts and hashes | Emulator-only; import on the real project (and its read cost) is Phase 10. |
| FR-045 | Separate dataset versions without overwriting existing data | P0 | Complete | T17 (version B leaves A intact), T11, T13, T12 (v2 keeps dataset version) | n/a |
| FR-046 | Audit sensitive actions and submission provenance; tamper-resistant | P0 | Complete | T1, T8, T15, T19 (append-only, detail validated), C-A1 to C-A5, F-E36 | `relink` events written by the operator script (Phase 09, T20). |
| FR-047 | Optional documented import of legacy local JSON reviews | P1 | Blocked (external) | n/a | Not built. LEGAL_OPEN_QUESTIONS keeps it optional pending LQ-10 (do historical exports exist and may they be migrated). |
| FR-048 | Adjudication, reopening, agreement UI, gold promotion | P2 | Deferred | n/a | P2 by definition; SRS says not implemented until methodology agreed (LQ-07). |
| VAL-01 | Verdict and statutes-only present, with allowed enum values | n/a | Complete | T4 (`firebase/tests/validation.test.ts`), T5, T19 (`workspace-contract.test.ts`), F-I3, F-E27 | Rule set provisional until LQ-01. |
| VAL-02 | Needs changes requires non-blank note or suggestion | n/a | Complete | T4, T6 (whitespace parity), T19, F-I3 | Provisional until LQ-01. |
| VAL-03 | Unsure requires non-blank overall note | n/a | Complete | T4, T6, T19, F-I3 | Provisional until LQ-01. |
| VAL-04 | Each citation labelled, or own suggestion when not Approve | n/a | Complete | T4, T6, T14, T19, F-U6, F-I3, F-E27 | Provisional until LQ-01. |
| VAL-05 | Every missing authority has a non-blank reason | n/a | Complete | T4, T6, T14, T19, F-I3 | Provisional until LQ-01. |
| VAL-06 | Approve cannot have missing authority entries | n/a | Complete | T4, T19, F-C5, F-I3, F-E27 | Provisional until LQ-01. |
| NFR-01 | Zero recurring spend; verify plan and availability before pilot | P0 | Blocked (external) | F-U1 (`frontend/src/lib/firebase-config.test.ts`), T13 (scripts refuse non-demo projects) | No Firebase project exists. Plan, billing state and Spark availability verifiable only in Phase 10 (needs OQ-02, D6). |
| NFR-02 | Deny by default; scoped authorization; no secrets; allow/deny tests | P0 | Complete | T1 to T3, T16, T18, T19, T20, T13, F-U1, `npm run secret:scan` (CI) | Secret scan added to CI. Rules deployment test is Phase 10. |
| NFR-03 | Minimise PII; restricted exports; notice; retention documented | P0 | Blocked (external) | T12 (pseudonyms only, no emails or UIDs), T13 (encrypted backups) | Notice, retention, data location and recipients undecided: LQ-08 (and D6). |
| NFR-04 | No unacknowledged loss shown as saved; atomic idempotent submit | P0 | Complete | T8, T17, F-U6, F-I3, F-E26, F-E29, F-E31 | n/a |
| NFR-05 | p95 queue ≤4 s, navigation ≤2 s at 10 Mbps/100 ms | P0 | Partial | Report §5 (single runs, emulator backend) | First-visit timings measured at 1.6 Mb/s and unthrottled. p95 at the SRS profile against the real backend needs Phase 10. |
| NFR-06 | Autosave debounce ~1–2 s, acknowledged status, retry, flush | P0 | Complete | F-U6 (`review-editor.test.ts`), F-C5, F-E26, T14 (draft save cost) | D3 adds a 15 s minimum interval (approved deviation). No offline persistence, as the SRS allows. |
| NFR-07 | WCAG 2.2 AA target for core flows; automated plus manual | P0 | Partial | axe in F-E2, F-E16, F-E24, F-E32, F-E40; full-rule scan (report §6); F-C5 landmarks | Wordmark and duplicate-landmark issues fixed. Manual keyboard and screen-reader checks (U-A2, U-A4) not done. |
| NFR-08 | Current Chrome, Firefox, Edge; usable narrow mobile layout | P0 | Partial | Full Playwright suite in Chromium 159 and Firefox 159 (45 of 45 each), F-E44 | WebKit cannot run locally without system libraries (needs sudo); CI runs it once pushed. Edge not run separately (Chromium engine). |
| NFR-09 | Modular, typed, CI lint/typecheck/test/build, documented setup | P0 | Partial | `.github/workflows/portal-ci.yml`, local gates (report §7) | The CI failure on PR #28 and main (F-E18) is fixed locally (F-U11); nothing is pushed, so CI has not run on Phases 08 and 09. |
| NFR-10 | Encrypted backup, isolated restore test, RPO 24 h/RTO 1 day | P0 | Blocked (external) | T13 (`scripts/test/backup.test.ts`, 22 tests) | Backup and restore verified in the emulator. Restore drill on the real project, schedule and key custodian (D12/R13) are Phase 10. |
| NFR-11 | Measure storage, reads/writes, transfer; monitor quota in pilot | P0 | Blocked (external) | T14, F-I2, F-I3, F-I4 (request counts) | Emulator cannot report billing. Confirmation on the controlled project (Phase 10) and monitoring during the pilot (Phase 11). |
| NFR-12 | HTTPS, safe rendering, CSP/headers, XSS and escalation tests | P0 | Partial | F-E42, F-E43, F-C5 (markup shown as text), T12 (CSV), T1, T18, T19 | CSP and headers built and tested under the preview server. HTTPS and HSTS on the Hosting domain, and real Google sign-in under the CSP, are Phase 10. |
| NFR-13 | Actionable errors without sensitive data; quota monitoring; triage | P0 | Partial | F-C2, F-U7, F-U13, F-U14, F-E45 | Plain messages for quota, offline and failed downloads. Quota monitoring and triage are Phase 10 and 11. |
| NFR-14 | Deterministic, reproducible exports with count/content checksums | P1 | Complete | T12 (byte-identical repeat export, manifest checksums), T17 (deterministic artifact) | n/a |
| LQ-01 | Are verdicts, labels, guide and validation rules final? | n/a | Blocked (external) | T5, T19 (v1 preserved) | Open; owner Himath with legal/research lead. v1 kept. |
| LQ-02 | Which questions assigned; one or several lawyers each? | n/a | Blocked (external) | n/a | Open; research lead. Explicit assignment by ID only. |
| LQ-03 | May Approve combine with statutesOnly No/Unsure? | n/a | Blocked (external) | T4 (LQ-03 case allowed, as legacy) | Open; legal/research lead. |
| LQ-04 | Independent claim scores, or linked evidence only? | n/a | Blocked (external) | n/a | Open; research lead. No new taxonomy built. |
| LQ-05 | Who handles missing authority, applicability, ambiguity, corrections? | n/a | Blocked (external) | n/a | Open; blocks the pilot. Existing fields captured only. |
| LQ-06 | When may agent notes be disclosed; bias risk? | n/a | Blocked (external) | T3 (default deny) | Open; blocks release of FR-037. |
| LQ-07 | Reopening, disagreement resolution, gold promotion | n/a | Blocked (external) | T9 (submitted immutable) | Open; adjudication deferred (FR-048). Revoked drafts kept read-only. |
| LQ-08 | Consent, retention, identity access, region, privacy obligations | n/a | Blocked (external) | n/a | Open; blocks Phase 10 and real participants (FR-001, NFR-03). |
| LQ-09 | Is public Git exposure of machine labels acceptable? | n/a | Blocked (external) | n/a | Open; four options in LEGAL_OPEN_QUESTIONS §3, none chosen. |
| LQ-10 | Are historical local exports available and authorized? | n/a | Blocked (external) | n/a | Open; determines FR-047. |
| OQ-01 | Reviewer count, pilot length, assignment policy, target | n/a | Blocked (external) | n/a | Open; provisional 10 reviewers × 15 questions/day. |
| OQ-02 | Owners of cloud project, OAuth branding, backups, incidents | n/a | Blocked (external) | n/a | Open; blocks Phase 10. No project created. |
| OQ-03 | Acceptable downtime; fallback on quota exhaustion | n/a | Blocked (external) | n/a | Open; manual export and recovery procedure proposed. |
| OQ-04 | Domain, accessibility expectations, invitations, languages | n/a | Blocked (external) | n/a | Open; English UI, provider subdomain, manual invitation as defaults. |

| Status | Phase 08 end | Phase 09 end |
| --- | --- | --- |
| Complete | 37 | 43 |
| Partial | 11 | 6 |
| Incomplete | 1 | 0 |
| Deferred | 1 | 1 |
| Blocked (external) | 21 | 21 |
| Total | 71 | 71 |

Ambiguities carried from the matrix review:

- SRS §11 numbers deployment as Phase 09 and the pilot as Phase 10;
  `IMPLEMENTATION_PLAN.md` uses 10 and 11. This report follows the plan.
- `PHASE_07_REPORT.md` §2 maps the guide to FR-037; FR-014 is the guide
  requirement. FR-038's text calls the unsaved-work warning P0 although the
  row is P1.
- NFR-06 asks for an autosave debounce of about 1 to 2 s; D3 adds a 15 s
  minimum interval. Treated as an approved refinement.
- `relink` is mapped to FR-002; the SRS has no explicit account-recovery
  requirement.
- No requirement was added or removed in Phase 09.

## 3. What was built

| Item | Decision followed | Result |
| --- | --- | --- |
| `relink` operator command | Complete in Phase 09 | Moves a reviewer's pseudonym from a suspended account to a new pending one in one transaction (registry, both user documents, audit event), then moves each open assignment and its draft. Submitted reviews stay under the old account. Refuses unsafe cases; idempotent and resumable. The old account is marked `relinkedTo` and the rules refuse any later admin change to it. T20 (9 tests) plus two rules tests. |
| Self-export for revoked assignments | Resolve under the access policy | Assignments now record the question's matter and order (checked by the rules against the question). The self-export uses them, so a submitted review stays exportable after revocation without giving the reviewer back read access to the question. No read rule was widened. Revoked assignments made before Phase 09 lack the placement and are listed as left out. |
| Collapsed queue (P06-3) | Phase 09 gap | 56 px rail at 1040 to 1279 px with submitted count; the list opens as a drawer. |
| Session expiry (ST-A5) | Phase 09 gap | When a session ends unexpectedly, unsaved text is held in the tab's memory for that account. After signing in again with the same account, reopening the question restores and saves it, or opens the conflict view if the review changed meanwhile. Built without the modal the spec describes; the text is lost if the tab is reloaded or closed, or another account signs in. |
| Security headers and CSP | NFR-12 | `firebase.json` Hosting headers on every path; the same values in `frontend/security-headers.ts` for the preview server, so every Playwright run is under the CSP. |
| Failed module download | Found in testing | One retry, then "The portal could not finish loading" with Reload the page, instead of an endless loading screen. |
| Error wording | Reliability | Admin pages now name quota exhaustion and lost connections instead of always saying "check your connection". |
| Secret scan | NFR-02 | `npm run secret:scan` over committed and committable files; in CI. |
| Cross-browser projects | Browsers | Playwright Chromium, Firefox and WebKit projects; `npm run e2e:all`; CI installs WebKit's system libraries. |
| Housekeeping | Decision table | Dark Walnut processes stopped (only those confirmed to belong to it) and its clean worktree removed. Branch `ui/dark-walnut-theme` (4 unique commits, no remote) kept: deleting it needs `git branch -D`, which needs your approval. Lint issues in `SRS.md` and `CLAUDE_PHASE_02_PROMPT.md` fixed with formatting changes only. |
| Operating guides | Documentation | `docs/guides/`: reviewer, administrator, operator, backup and restore, deployment, troubleshooting, security incidents. |

## 4. Security review

Verified means tested against the emulator's rules boundary (direct SDK
calls, not only the UI) or by inspection of the built output. Emulator
limit means the emulator cannot show it. Cloud means it must be checked on
the controlled project.

| Area | Finding | Evidence | Status |
| --- | --- | --- | --- |
| Authentication and sessions | Google sign-in is simulated by the emulator; UIDs, pending state and sign-out reset behave as specified | F-E6 to F-E16, T1 | Verified; real OAuth is Cloud |
| Reviewer isolation, unauthorised reads and writes | Every read and write tied to the caller's UID and an active assignment | T1 to T3, T16, T19 | Verified |
| Privilege escalation | Clients cannot write status, pseudonym, `adminRole` or `relinkedTo`; admins cannot change themselves or other admins | T1, T18, T19, Phase 09 rules tests | Verified |
| Immediate admin revocation | Rules need `adminRole`, removed first, so admin reads stop on the next request. The browser session itself ends only when the client next refreshes its ID token (on focus, at most once a minute, or at expiry): after a reload the page shows Access denied or the sign-in page. F-E39 previously assumed an immediate sign-out; corrected. | F-E25, F-E39, T18 | Verified at the rules; session end is Emulator limit / Cloud |
| Suspended reviewers and revoked assignments | Next request refused; research content removed from the page; only the reviewer's own text kept for copying | T1, F-C5, F-E38, F-E39 | Verified |
| Concurrent admin operations | Duplicate pseudonym claims and stale account changes fail; the UI reloads and asks again | T19, F-I4 | Verified |
| Submitted-review immutability | No update or delete after submission, for reviewers and admins; relink never moves submitted reviews | T9, T19, T20 | Verified |
| Agent assessments | Denied to every client; not in question documents or built assets | T3, T17, F-E21 | Verified in emulator and local build; deployed assets are Cloud |
| Browser storage and caches | Sign-out clears query caches and terminates Firestore; held drafts are memory only and account-bound. Downloads and the browser's own HTTP cache are outside the portal's control; no erasure is claimed | F-C4, F-E12, F-E31, F-U12 | Verified for portal state |
| Cross-account leakage | Account switch on one tab starts from empty stores; held drafts dropped for another account | F-C4, F-C8, F-U12 | Verified |
| XSS | React text rendering only; no `innerHTML`, `eval` or `dangerouslySetInnerHTML`; CSP without inline script; markup in scenario and statute text renders as text | F-C5 (Phase 09), F-E43, source grep | Verified |
| CSV formula injection | Cells starting with `=`, `+`, `-`, `@`, tab, CR or LF (also after whitespace or BOM) are prefixed with `'` | T12 (`contract/test/contract.test.ts`) | Verified (existing test) |
| Dependency vulnerabilities | 28 advisories, all on the reviewed allowlist (review by 2027-01-06). The four high advisories in production dependencies come through `@grpc/grpc-js`, which the browser bundle does not contain (checked in `dist/`) | `npm run audit:gate` | Accepted with review date |
| Secrets | No credential patterns in 233 committable files; the scan fails on a planted key | `npm run secret:scan` | Verified |
| Production headers and CSP | Headers present on every path; no CSP violations across sign-in, workspace, statute source, sign-out and every admin page, in Chromium and Firefox. Fixed: Zod's `new Function` probe (now `jitless`) and Radix's injected `<style>` (menus now non-modal) | F-E42, F-E43 | Verified with the preview server; deployed headers and real Google sign-in under the CSP are Cloud |
| Production assets | Source maps are built but excluded from Hosting by `firebase.json` | `firebase.json` `ignore` | Inspection; confirm on deploy (Cloud) |
| Rules headroom | Worst case 29% (submit update path), at least 20% required | T14 | Verified in emulator; Cloud recheck |

No finding was suppressed or allowlisted in Phase 09.

## 5. Reliability and performance

### Reliability scenarios

| Scenario | Behaviour | Evidence |
| --- | --- | --- |
| Network interruption, offline editing | Text stays on the page; status "Offline: not saved"; saves on reconnect | F-U6, F-C5, F-E26 |
| Failed autosave | "Not saved" with the reason and Retry now; never shown as saved | F-U6, F-C5 (SV-3) |
| Session expiry | Unsaved text held for the same account and restored (§3) | F-U12, F-C8, review-editor restore tests |
| Concurrent editing | "Changed elsewhere" with Compare and Use latest | T10, F-C5, F-E29 |
| Duplicate submission, lost acknowledgement | Deterministic IDs; a retried submit is recognised as already done | T8, F-U6, F-E28 |
| Revocation or suspension while editing | Content removed, own text kept for copying, nothing saved | F-C5, F-E38, F-E39 |
| Admin rights removed during admin work | Admin pages close; cached admin data dropped | F-E39, F-C7 |
| Quota exhausted | Plain message naming the daily limit, on reviewer and admin pages | Dashboard, `failureText`, F-U14 |
| Failed module download | Retry, then plain message with reload | F-U13, F-E45 |
| Interrupted import | Staged import; read-back verification; a mismatched artifact refused | T17 |
| Backup and restore failures | See §8 | T13, T20 |

### Performance (measured before any change)

Chromium, browser cache disabled, each step a full page load, emulator
backend, local preview server without compression. These are worst-case
first visits on this machine, not production figures.

| Step | Unthrottled | 1.6 Mb/s, 150 ms latency |
| --- | --- | --- |
| Landing page | 278 ms (LCP 228 ms) | 1,448 ms (LCP 1,452 ms) |
| Sign-in to populated dashboard | 3,240 ms | 8,372 ms |
| Dashboard to workspace | 403 ms | 7,095 ms |
| Open a cited statute section | 198 ms (4 requests) | 368 ms |

| Bundle (gzip) | Size |
| --- | --- |
| First load: entry, shared chunks and CSS | about 160 KiB |
| Firebase SDK (loaded on demand) | 164 KiB |
| Workspace page chunk | 17 KiB |
| All JavaScript | 413 KiB (1,312 KiB raw) |
| Fonts (woff2, cached once) | 426 KiB and 229 KiB |

Every page is lazy-loaded and hashed assets are cached as immutable, so a
returning reviewer downloads almost nothing. No optimisation was made:
nothing measured justified a code change. The largest single cost is the
two fonts. Subsetting them would save most of that, but it modifies
OFL-licensed files whose checksums the design-system test pins, so it is
left as a decision (P2). Read and write costs are unchanged from the
Phase 08 meters (F-I2 to F-I4, T14); assignments are two fields larger.
NFR-05's p95 targets at 10 Mb/s against the real backend need Phase 10.

## 6. Browsers and accessibility

| Browser | Version | Result |
| --- | --- | --- |
| Chromium (Chrome for Testing) | 159.0.8154.6 | 45 of 45 |
| Firefox | 159.0 | 45 of 45 |
| WebKit | Playwright build 2388 | Not run: the browser needs system libraries (`sudo npx playwright install-deps`), a system change that needs your approval. CI installs them. |
| Edge | n/a | Not run separately; same engine as Chromium |

Viewports tested in F-E44: desktop 1440 px (all panes inline), laptop
1100 px (queue rail), tablet 820 px and phone 390 px (drawers), with no
horizontal overflow, plus the admin menu at phone width. Two phone
overflows were found and fixed: the header (now wraps below 700 px) and
admin tables, whose hidden column headers widened the page until the table
container became their positioning context.

Accessibility (WCAG 2.2 AA target):

- axe with every rule enabled, including best-practice and experimental,
  on 13 pages: the header wordmark finding (`label-content-name-mismatch`)
  is fixed, and a duplicated landmark name in the workspace ("Question"
  twice) is fixed and now covered by a test. One experimental finding
  remains and was judged a false positive: `p-as-heading` on the question
  ID in the dashboard's Continue card, which already sits under a real
  heading.
- The CI axe gate (serious and critical, WCAG tags) passes on every page
  in Chromium and Firefox.
- Not done: the manual keyboard walkthrough (U-A2), 200% text and 320 px
  reflow check (U-A3) and screen-reader checks with NVDA and VoiceOver
  (U-A4). Automated results do not establish WCAG conformance.

## 7. Quality gates

| Gate | Result |
| --- | --- |
| Vitest, all projects with the emulators | 480 of 480 (447 existing, 33 new). Contract 34, emulator 212, frontend 211, frontend-emulator 23. |
| Playwright, Chromium | 45 of 45 (41 existing, 4 new) |
| Playwright, Firefox | 45 of 45 |
| Playwright, WebKit | Not run locally (§6) |
| TypeScript, ESLint, Prettier | Clean |
| Dependency gate | Pass (28 reviewed advisories) |
| Secret scan | Pass |
| Production build | Pass |
| markdownlint (all portal docs, including `SRS.md` and the Phase 02 prompt) | 0 issues |
| Legal parity (T5, T6, T19) and export compatibility (T12) | Pass, inside Vitest |
| Rules headroom (T14) | calibration 83; admin assign 78%, approve 78%, revoke 90%; submit create 45%, submit update 29% (worst), draft save 42% |

Logs: `reports/raw/phase09-vitest.log`, `phase09-e2e-chromium.log`,
`phase09-e2e-firefox.log` (ignored by Git). No test was removed and no
assertion weakened. One expectation was corrected: F-E39 now accepts the
Access denied page as well as the sign-in page after a reload, because
Firebase does not end a browser session until the ID token is refreshed
(§4); it also asserts that no admin content is shown.

New tests: T20 (9), rules tests for relinked accounts and assignment
placement (2), F-U11, F-U12, F-U13, F-U14, F-C8, review-editor restore (4),
own-export revoked case, F-C5 additions (rail, landmarks, late evidence
answer, markup as text) and F-E42 to F-E45.

Defects found and fixed in Phase 09:

1. Rapid filter and search changes on the dashboard lost one of the two
   updates (the CI failure at F-E18). Fixed with `useParamUpdater`.
2. Zod's JIT probe violated the CSP. Fixed with `jitless`.
3. Radix modal menus injected a `<style>` element, violating the CSP.
   Menus are now non-modal.
4. Phone width: the header overflowed by 113 px.
5. Phone width: admin tables widened the page by up to 336 px.
6. A failed module download left the page loading forever (seen in
   Firefox when a navigation interrupted a download).
7. Workspace had two landmarks named "Question".
8. Admin pages called a quota error a connection problem.

Not resolved, intermittent: in one of four full Vitest runs, five
`relink` tests timed out at 60 s; in two others the idempotency test took
25 s and 32 s (it passes, under the limit). Run alone, the file takes
about 10 s. The transaction code read several documents with parallel
`tx.get` calls; it now uses one `tx.getAll`, the documented form, but the
final full run still showed a 25 s case, so that was not the cause. The
pattern (slow only after other suites have used the same emulator) points
to lock waits in the shared Firestore emulator, but this is not proven.
It could make CI fail by timeout.

## 8. Backup and recovery

Revalidated in the final run: T13 (22 tests) covers encryption, isolated
restore into an empty database, resume after interruption, refusal of
corrupt, truncated, tampered, wrong-key, incomplete, duplicate,
other-project and incompatible backups, broken relationships, and
operator guards. T20 adds the relink state: a snapshot taken after a
relink passes the relationship checks (registry holder, `relinkedTo`
target, audit targets). Audit events and dataset documents are restored
byte for byte (hash comparison).

Auth accounts and Firestore records must be recovered together because
documents are keyed by UID. The procedure (`docs/guides/backup-and-restore.md`)
exports Auth with `firebase auth:export` alongside each Firestore backup,
imports Auth first on recovery, then restores Firestore. It is unverified
until the controlled cloud project; until then the scripts refuse
cross-project restores. The production backup key custodian, second copy,
schedule and retention remain open (R13).

## 9. Deployment preparation

Prepared, not run: `docs/guides/deployment.md` covers Hosting
configuration, environment and Firebase config changes, Google sign-in and
authorised domains, rules and indexes, headers, SPA routing, caching, CI,
dataset import, operator admin setup, deployment verification, rollback
and quota monitoring, and has the 13-step controlled cloud checklist.

Checked against current Firebase documentation: Spark Firestore allows
50,000 reads and 20,000 writes per day, resetting around midnight Pacific
time, with one free database per project; a Spark project that exceeds a
product's free quota has that product shut off for the rest of the
period. Hosting storage and transfer limits were not confirmed and are on
the checklist. Nothing from the emulator says anything about billing or
quotas.

## 10. Research decisions still open

LQ-01 to LQ-10 and OQ-01 to OQ-04 are unchanged and open; see
`LEGAL_OPEN_QUESTIONS.md`. Those that block release: LQ-08 (consent,
privacy notice, retention, region), OQ-02 (project and backup ownership),
LQ-06 (agent-note disclosure, for FR-037), LQ-09 (public repository
exposure of machine labels). Also open: D6 (region), R13 (backup key
custodian), the font subsetting decision, and approval of the ST-A5
deviation (no modal).

## 11. Readiness and release blockers

Technical readiness for Phase 10 (controlled, synthetic data): ready,
once the CI run on GitHub passes. Readiness for real reviewers and real
data: not ready. The research team's authorisation to release real data is
a separate decision that this report does not make.

| ID | Priority | Issue | Owner needed |
| --- | --- | --- | --- |
| B1 | P0 | No Firebase project: every Cloud item in §4 and the checklist in `deployment.md` is unverified | Project owner (OQ-02) |
| B2 | P0 | Privacy notice is a placeholder; consent, retention and region undecided | Research lead (LQ-08, D6) |
| B3 | P0 | Backup key custodian and restore drill on the real project | Research lead (R13) |
| B4 | P0 | Manual accessibility checks U-A2 to U-A4 not done | QA with a screen-reader user |
| B5 | P0 | CI has not run on Phases 08 and 09; `main` is red since PR #28 was merged with a failing check | Push and CI, with your approval |
| B6 | P1 | WebKit and Safari unverified | Approve `install-deps` locally, or rely on CI |
| B7 | P1 | NFR-05 p95 not measured at the SRS profile on the real backend | Phase 10 |
| B8 | P1 | ST-A5 built without a modal; held text lost on reload | Approve or request change |
| B9 | P2 | Fonts are 655 KiB; subsetting needs a licence and checksum decision | Design owner |
| B10 | P1 | Intermittent relink test slowness in full runs (cause unknown; can time out CI) | Developer: isolate the emulator per suite or find the lock holder |
| B11 | P2 | Dependency allowlist review due 2027-01-06 | Operator |
| B12 | P2 | Branch `ui/dark-walnut-theme` kept; deletion needs `git branch -D` approval | You |

## 12. Phase 10 checklist

1. Approve the push of Phases 08 and 09 and confirm CI passes in all three
   browsers.
2. Name the project owner (OQ-02) and region (D6); create the Spark
   project only with your approval.
3. Change `frontend/src/lib/firebase-config.ts` and the operator guards to
   accept that project, and nothing else.
4. Run the 13 checks in `docs/guides/deployment.md` with synthetic data;
   record them in `CLOUD_VERIFICATION_REPORT.md`.
5. Decide the backup key custodian and run the restore drill (R13).
6. Complete the manual accessibility checks.
7. Only after LQ-08 is decided and the notice is final: consider real
   reviewers.

## 13. Local demo

The demo runs on <http://localhost:5180> against the emulators, seeded
with synthetic accounts (`reviewer.one@example.test`,
`admin@example.test` and others; see `scripts/src/accounts.ts`).
