# Legal QA review portal: security and threat model

| Field | Value |
| --- | --- |
| Status | Conditionally approved. S1–S10 verified in POC-A and S17–S21 in POC-B (Firestore emulator, 2026-12-04). S11–S16 are Phase 09 work. |
| Date | 2026-12-04 |
| Scope | Browser app, Firestore rules, Hosting, operator scripts, research data |

## 1. Assets

| Asset | Why it matters |
| --- | --- |
| Submitted reviews | Research results; must be attributable, complete and unaltered (NFR-04, FR-035) |
| Drafts | Reviewer work in progress (FR-033) |
| Agent assessments | Revealing them before review biases the lawyer (FR-025) |
| Reviewer identities and emails | Personal data (NFR-03, LQ-08) |
| Admin claim and operator credentials | Bypass every control |
| Dataset versions | Reproducibility of the benchmark (FR-045) |

## 2. Actors and trust

| Actor | Trust | Boundary |
| --- | --- | --- |
| Anonymous visitor | None | Hosting shell, static corpus |
| Signed-in pending or suspended user | Authenticated, unapproved | Own `users` document only |
| Active reviewer | Approved; may be curious or careless | Own assignments, questions and reviews |
| Admin | Trusted for access management, not for review content | Approvals, assignments, progress; cannot edit reviews |
| Operator | Holds Admin SDK credentials | Import, export, backup, admin claim; bypasses rules |

The browser is untrusted. Any check the UI performs is repeated in rules
(FR-032, NFR-02).

## 3. Threats and controls

| ID | Threat | Control | Test |
| --- | --- | --- | --- |
| S1 | Self-approval or role escalation through direct SDK writes | `status`, `reviewerId` and the admin claim are writable only by admin or operator; create forces `pending`; reviewers cannot create assignments | T1 |
| S2 | Reading another reviewer's queue, drafts or submissions | Every read is tied to `resource.data.uid == request.auth.uid`; list queries must filter on `uid` | T2 |
| S3 | Reading questions without an assignment | Question `get` requires an active assignment `{v}__{qid}__{uid}` | T2 |
| S4 | Reading agent notes before review | `agentNotes` denies all client access; no agent fields in question documents or the Hosting bundle | T3 |
| S5 | Submitting an invalid review through the SDK | Rules enforce VAL-01 to VAL-06 and structure | T4–T7 |
| S6 | Forging `submittedAt`, ownership or revision | Server time required; immutable keys checked with `diff().affectedKeys()` | T8, T10 |
| S7 | Editing, deleting or reverting a submitted review | No update or delete when `state == 'submitted'`; no delete at all | T9 |
| S8 | Duplicate submission, or submission without an audit record | Deterministic audit ID plus `existsAfter` in the same batch | T8 |
| S9 | Suspended user keeps working with a valid token | `users` status read on each protected request; live listener in the client (Phase 05) | T1, F-E13 |
| S10 | Oversized or deeply nested payloads (cost, denial of service) | Key allow-lists, joined-length bounds, list bounds; 1 MiB document limit | T7 |
| S11 | XSS through legal text, notes or suggestions | React text rendering only; no `dangerouslySetInnerHTML`, `innerHTML` or `eval` in the source (checked in Phase 09); highlight built from ranges; CSP without `unsafe-inline` or `unsafe-eval` | F-E42, F-E43 (CSP present and no violations); no injected-payload test yet |
| S12 | CSV formula injection in exports | Shared `toCsv()` guard from legacy | T12 |
| S13 | Operator key leaked to Git or the bundle | Keys outside the repository; `.gitignore` patterns; Phase 09 pattern scan of tracked and untracked files found no keys or tokens; source maps excluded from Hosting | T13; Phase 09 scan (manual, not yet in CI) |
| S14 | Quota exhaustion caused by abuse | Unapproved users can read almost nothing; App Check optional; usage monitoring (R1) | T14 |
| S15 | Stale evidence shown for a different question | Queries keyed per dataset version and section, so a late answer only fills its own cache entry (FR-024) | F-C5 "late answer" test (Phase 09) |
| S16 | Leftover state after switching accounts | Sign-out clears memory caches and terminates Firestore; held drafts (S34) are kept only for the same account (FR-005) | F-C4, F-E12, F-E31, F-U12 |
| S17 | Backup file stolen or copied | AES-256-GCM with a 32-byte team key; file mode `0600`; never written inside a Git work tree | T13 |
| S18 | Backup corrupted, truncated, tampered with, replayed from another project, or built from an older data model | GCM authentication with the header as authenticated data; per-document and set hashes; counts; duplicate, version, project and relationship checks, all before any write | T13 |
| S19 | Restore overwrites live data, or two restores interleave | Restore only into an empty database; `_restore/{backupId}` marker with resume; a second restore is refused while one is in progress; markers are unreadable by clients | T13 |
| S20 | Operator script pointed at the wrong project | POC-B scripts refuse unless the emulator is configured and the project ID starts with `demo-`; live use needs Phase 10 approval | T13 |
| S22 | Stale admin claim after revocation | Revoke also revokes refresh tokens; the client refreshes the token on focus and on status change; since Phase 07 the rules also require `adminRole` (S27), so a stale claim grants nothing | T15, T18, F-E14 |
| S23 | Sign-in left behind on a shared computer | Session persistence (tab or window lifetime); account chooser on every sign-in; full reset on sign-out | F-E7, F-E12 |
| S24 | A corrupted, edited or mismatched dataset is imported, or an imported version is silently replaced | Artifact file hashes, strict schemas, reference checks, version and format checks before any write; staged import with read-back hash verification; one-way activation; a different artifact under an existing version is refused | T17 |
| S25 | Restricted agent assessments reach reviewers through question documents, caches or static assets | Split at preparation; strict client schemas; `agentNotes` denied to every client role; no data files in the frontend build | T17, F-E21 |
| S26 | Statute corpus read or changed by unapproved users | Instrument and section `get` requires an active account; no list; no client writes | T16 |
| S27 | Admin rights outlive their revocation, or a user grants them to themselves | Option B (Phase 07): `isAdmin()` needs the claim and the operator-set `adminRole` field; no client can write the field; grant rolls back on partial failure and revoke removes the field first, reporting any incomplete step | T18, accounts tests, F-E25 |
| S28 | A review is changed after submission, overwritten by a stale session, or submitted without passing the six rules | Rules: revision must be previous + 1, owner and active assignment, VAL-01 to VAL-06 and D2 size limits on submit, review and audit event in one batch, submitted reviews immutable; client shows "Saved" or "Submitted" only after server acknowledgement | T4–T11, F-I3, F-E27 to F-E30 |
| S29 | Unsaved review text or a queued write from one account reaches the next account on a shared computer | Sign-out flushes with a 10 s limit and asks before discarding; Firestore is terminated (queued writes dropped) before the next sign-in; editors are keyed by account and question | F-U7, F-E31 |
| S30 | Research content stays visible, cached or writable after an assignment is revoked or an account suspended while a page is open | The workspace stops requesting the question and removes the scenario, facts, claims, citations, question list and statute text from the page; `AccessCleanup` drops the question (revocation) or every cached query (suspension) and every `["admin", ...]` query when admin rights end; the editor locks, so no save or submission is attempted (the rules refuse them anyway). Only the reviewer's own fields remain, read-only, with a plain-text copy of unsaved input to copy before leaving. The same applies when the assignment listener is refused (an account suspended while offline is refused on reconnect). | F-C5, F-C7, guard tests, F-E38, F-E39 |
| S31 | An admin approves themselves, edits another admin, gives two accounts the same pseudonym, or leaves an account change unaudited | Rules (Phase 08): no admin change to their own document or to an `adminRole` account; status must change, to `active` or `suspended` only; `active` needs a pseudonym; a new pseudonym must be claimed in `reviewerIds/` in the same batch (create-only, so concurrent claims cannot both win); the `user` audit event's `detail` must match the status before and after, and a suspension needs a reason | T19 (administration), F-I4, F-E36 |
| S32 | Research exports or reviewer self-export reveal identities or agent assessments | Exports stay the operator CLI (D11): pseudonyms only, no email or UID, no `agentNotes`. The reviewer self-export builds the same legacy files from the reviewer's own submitted reviews only, in the browser, from data the rules already let them read. | `scripts` export tests, F-U10, F-E41 |
| S33 | A relink moves a pseudonym to the wrong account, or both accounts end up active with one pseudonym | Operator-only; old account must be suspended and new one pending with no pseudonym; registry must name the old account; the old account is marked `relinkedTo` and the rules refuse any later admin change to it; submitted reviews never move; backup relationship checks cover the registry and `relinkedTo` | T20 (relink), administration rules test |
| S34 | Unsaved text kept after an unexpected end of session reaches another account | Held only in the tab's memory, keyed by account; any sign-in by another account or a sign-out drops it; never written to browser storage | F-U12, F-C8 |
| S35 | Clickjacking, MIME sniffing, referrer leaks, script injection through third-party origins | Hosting headers on every path: CSP (`default-src 'self'`, no inline script or style), `frame-ancestors 'none'`, `X-Frame-Options: DENY`, `nosniff`, `Referrer-Policy`, `Permissions-Policy`, COOP `same-origin-allow-popups`, HSTS. The preview server sends the same set (plus emulator origins) so tests run under it. | F-E42, F-E43 (Chromium and Firefox) |
| S21 | Private annotations or credentials committed to Git | Scripts refuse output, keys and backups inside any Git work tree; `qa/portal/.gitignore` covers keys, backups, exports, service accounts and `.env*`; a test runs `git check-ignore` on each pattern | T13 |

## 4. Rules (implemented in POC-A)

The rules are in `qa/portal/firebase/firestore.rules`. All 85 POC-A tests
pass against them in the Firestore emulator (`POC_A_REPORT.md`). Rules
language behaviour was checked in the emulator before it was relied on:

| Behaviour | Result |
| --- | --- |
| `'\u001E'` string escape and the RE2 `\x{1E}` class | Work |
| Explicit whitespace class equal to the JavaScript `trim()` set | NBSP, U+FEFF, U+2028, U+3000 and VT treated as whitespace; U+0085, U+200B, U+180E and U+200D not, as in V8 |
| `String.size()` | Counts UTF-16 code units (𝐀 = 2, é = 1) |
| `List.join` | Silently converts ints, floats, booleans and nulls to strings, so it is not a type check |
| `join` then `split` round trip compared with the list | Type-strict; used as the per-element string check |
| `==` on lists and sets; ternary | Work, and are type-strict (`[5] == ['5']` is false) |
| Maps nested in a joined list | Evaluation error, so the request is denied |
| 11 `get()` calls in one request | Denied; the emulator enforces the documented limit of 10 |
| Expression budget | Enforced; denied once a calibrated padding rule passes about 1,000 expressions |

Structure of the rules:

- `isActive()` reads `users/{uid}` on each protected request, so suspension
  is immediate.
- `isAdmin()` additionally requires the `admin` token claim.
- `wellFormed()` holds the structural checks for drafts and submissions;
  `submittable()` holds VAL-01 to VAL-06.
- Submissions, assignments, revocations and account changes are valid only
  together with a deterministic audit event in the same batch, checked with
  `existsAfter`/`getAfter`.
- Phase 08: `isAdmin()` needs `isActive()`, the claim and `adminRole`
  (option B). Admin account changes follow `adminUpdateOk()` (S31) and the
  pseudonym registry `reviewerIds/{id}`; audit `user` events may carry a
  checked `detail` map.
- Nothing can be deleted, and frozen research data accepts no client
  writes.

Lookups per request: a review write uses at most 3 per document; an admin
assignment uses 5 per document and at most 8 per batch. The limits are 10
and 20. The Phase 08 approval batch (user, registry and audit) and the
revocation batch stay within the same limits; expression headroom is 80%
and 90% (`PHASE_08_REPORT.md` §5).

What the emulator cannot show:

- Custom claims are signed by Firebase Authentication and cannot be forged
  by a client. The test harness mints tokens freely, so "forged claim"
  cases test the rule logic, not token security.
- Production may count expressions differently from the emulator (R10).

## 5. Blinding limitation

The portal keeps agent assessments out of reviewer reads, question
documents and the static bundle. It cannot stop a reviewer from finding
them, because these tracked files in the public repository
`Draftly-LK/draftly-research` contain them:

- `qa/data/qa/proposed-gold.jsonl` holds provision roles, `block_reason`,
  `research_status` and `verified_pass`.
- `data/evaluvation/statutory-qa-v1/annotations/matters/*/legal-map.json`
  holds `why_relevant` and `verifier_note`.

The statement of this limitation and the options are in
`LEGAL_OPEN_QUESTIONS.md` LQ-09. Removing the files from the current tree
would not remove them from Git history or from existing clones and forks.

## 6. Secrets and operator credentials

- The Firebase web config (API key, project ID) is not secret. Access is
  controlled by rules, not by hiding the config.
- Admin SDK credentials are needed only from Phase 05 onward. Phase 02
  (POC-A and POC-B) uses the emulator with `demo-draftly-portal` and needs
  no credentials; the operator scripts refuse anything else.
- Store any service-account key outside the repository with mode `600`. Add
  `*service-account*.json`, `*.key.json` and `.env*` to
  `qa/portal/.gitignore`.
- Organisation policies can block service-account key creation (R8). The
  credential method is chosen with the project owner (OQ-02).
- Backups are encrypted with a 32-byte team key created by
  `draftly-portal-ops keygen` (mode `0600`, refused inside Git, never
  overwritten). The scripts refuse a key file that other users can read.
- Losing the key makes every backup unreadable; leaking it makes backups
  readable and forgeable (R13). The key needs a named custodian and a sealed
  second copy in the team's secret store. This procedure is part of the
  Phase 10 runbook.
- Exports contain private annotations. They are written only outside Git
  work trees, with mode `0600`, and carry pseudonyms instead of emails or
  UIDs.

## 7. Web security (Phase 09)

Built in Phase 09: `firebase.json` sets the headers in S35 on every path,
and `frontend/security-headers.ts` holds the same values for the preview
server. Two library behaviours had to change to run under the CSP: Zod's
JIT probe (`new Function`) is turned off with `z.config({ jitless: true })`
before any schema is built, and Radix dropdown menus run non-modal so that
no `<style>` element is injected. External statute links keep
`rel="noopener noreferrer"` as in legacy (NFR-12).

Verified in the emulator only. Real Google sign-in under the CSP, HSTS
on the Hosting domain and the deployed headers are Phase 10 checks
(`docs/guides/deployment.md`).

## 8. Privacy (pending LQ-08)

- Stored personal data: Google email and display name, plus the
  pseudonymous `reviewerId`. Exports use only the pseudonym.
- No analytics or external telemetry without approval (NFR-13).
- Retention, data location (the Firestore region is permanent),
  participant notice and authorized recipients must be approved before any
  real reviewer signs in (NFR-03, LQ-08).

## 9. Traceability

| Section | SRS IDs |
| --- | --- |
| §3 S1, S9 | FR-003, FR-004 |
| §3 S2, S3 | FR-010, FR-016, NFR-02 |
| §3 S4, §5 | FR-025, FR-037, LQ-06, LQ-09 |
| §3 S5–S8, §4 | FR-032, FR-034, FR-035, FR-036, FR-046 |
| §3 S11–S16, §7 | FR-005, FR-024, FR-042, NFR-11, NFR-12 |
| §3 S17–S21, §6, §8 | NFR-02, NFR-03, NFR-10, NFR-13 |
| §3 S24–S26 | FR-021, FR-025, FR-044, FR-045 |
