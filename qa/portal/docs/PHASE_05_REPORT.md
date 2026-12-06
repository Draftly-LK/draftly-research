# Phase 05 report: authentication and authorisation

| Field | Value |
| --- | --- |
| Date | 2026-12-06 |
| Branch | `feature/legal-annotation-portal` (local commits; not pushed) |
| Scope | Google sign-in through Firebase Auth (emulator), session persistence, access states, route guards, roles, operator admin-claim tool, synthetic demo accounts. Emulators only; no real Firebase project. |
| Result | 212 of 212 Vitest tests (180 existing, 32 new) and 16 of 16 Playwright tests (5 existing, 11 new). All quality gates pass. |
| Local review | Portal `http://127.0.0.1:5180/`, with the Auth emulator on 9099 and Firestore on 8080, all running now (§5) |

## 1. Summary

A visitor signs in with Google. Firebase Auth establishes who they are,
and the `users/{uid}` document decides what they can do:

- **Pending, missing or suspended accounts** go to an access page.
- **Active reviewers** go to the reviewer home.
- **Active administrators** (the `admin` claim plus an active account) go to
  the admin home.

Firestore Security Rules enforce all of this regardless of what the browser
does. The route guards only shape navigation. Every browser path below was
exercised through the real UI with the emulator's simulated Google sign-in:
direct URLs, account switching, live approval and suspension, claim
revocation and sign-out cleanup.

**Simulated versus real Google sign-in.** In the emulator, "Google" is a
local widget that issues unsigned test tokens. These tests prove the
portal's handling of identities and the rules' handling of tokens. They do
not prove real Google OAuth, consent-screen branding, authorised domains or
real token revocation. Those stay on the ADR-012 §14.3 controlled-project
checklist.

## 2. What was built

| Area | Implementation | SRS, AC or spec |
| --- | --- | --- |
| Sign-in | `lib/auth.ts`: Google pop-up with `prompt=select_account`; redirect fallback when the pop-up is blocked; redirect completion on load; plain error messages for cancel, network, rate limit, disabled account and configuration errors | FR-002, FR-006, P02-1 to P02-5 |
| Session persistence | `initializeAuth` with **`browserSessionPersistence`**: the sign-in survives a reload but not closing the tab or window, and a new tab must sign in again. In Node test runs, in-memory persistence. | Phase 05 requirement 3 |
| Session store | Uses `onIdTokenChanged`, so claim changes arrive with each token refresh. Creates the account's own pending document on first sign-in, exactly once. Retries after a profile error. Tells an ended session (revoked or expired) apart from a user sign-out. Refreshes the token when the account status changes and when the window regains focus (at most once a minute). | FR-002–FR-006, ST-A1–A5 |
| Schema | `contract/src/schemas.ts`: Zod `userProfileSchema` and `newPendingProfile()`. The client validates every `users` document; malformed documents give an error state (ST-D6). | ADR-011 §13.4 |
| Pages | P02 sign-in (navy panel, simulated-Google note), P03 access (pending, suspended, account set-up, error with retry; masked email; live), P04 denied, P11 account (identity, reviewer ID, role, session explanation, licences), reviewer home and admin home (access confirmation only; their content is Phase 07 and Phase 08) | P02, P03, P04, P11 |
| Routing | Guards now protect the routes: `RequireSession`, then `RequireActive`, then `SignedInShell`, then `RequireAdmin` for `/admin`. `/sign-in` and `/access` send active users to their home. The `next` return path accepts same-origin paths only. | ADR-011 §13.2 |
| Shell | `AppShell`: wordmark, role-aware navigation (Reviews; Admin for administrators), account menu (shadcn DropdownMenu converted to Draftly classes) with Account and Sign out | DESIGN_SYSTEM §6 |
| Operator tool | `draftly-portal-ops admin grant\|revoke` (needs the Auth emulator and a `demo-` project). Grant requires an active account. Revoke removes the claim and revokes refresh tokens. Both write an audit event. | FR-004, FR-046, ADR-006 |
| Demo accounts | `npm run demo:seed`: five synthetic `@example.test` Google accounts (§5) | Deliverable |
| Hygiene | The operator scripts no longer probe the Google Cloud metadata server against the emulator (`METADATA_SERVER_DETECTION=none`) | — |

New dependencies, exact pins chosen under the two-week rule:

- `zod` 4.6.7, in `contract`
- `@radix-ui/react-dropdown-menu` 2.2.1, in `frontend`

Neither adds an `npm audit` advisory.

## 3. Authorisation model as built

```text
Google (emulated) ──▶ Firebase Auth ID token {uid, email, admin?}
                         │
                         ▼
             users/{uid}.status  ─── missing ──▶ client creates own {status: pending} (create rule)
                         │
        pending/suspended │ active
          ▼               ▼
     /access        admin claim? ── yes ──▶ /admin (RequireAdmin) + reviewer pages
                          └── no ──▶ /review
Firestore rules: isActive() reads users/{uid}.status on every protected request;
isAdmin() = isActive() && token.admin == true; status, reviewerId and the claim are never
writable by the account itself (POC-A T1, Phase 05 F-I1).
```

| Threat (Phase 05 requirement) | Control | Evidence |
| --- | --- | --- |
| Self-approval or role change | Create rule forces `pending` and the token's own email; the owner may only update `lastQuestion` | POC-A T1; F-I1 (real client: status, revision, reviewerId and admin writes all denied) |
| Privilege escalation through the claim | The claim is only set by the operator tool (Admin SDK, emulator-only); the browser cannot set it | T15 |
| Stale admin claim after revocation | Revoke also revokes refresh tokens. The portal refreshes the token on focus and on status change; the rules deny admin reads once the token lacks the claim; suspension is immediate regardless (status is read per request) | T15 (stale window measured, then closed by refresh); F-E14 (UI moves to `/denied`) |
| Suspension while signed in | Live listener plus per-request status check in the rules | F-E13 (UI), POC-A T11 (rules) |
| Account switching on a shared computer | Session persistence; account chooser on every sign-in; full reset on sign-out and on switch | F-E7, F-E12, F-U3, F-I1 |
| Direct URL access | Guards redirect by state; rules deny the data anyway | F-C1 (20 role and URL cases), F-E9–F-E11 |
| Open redirect after sign-in | `safeNextPath` accepts only same-origin paths | F-C1 |
| Privileged credentials in the frontend | The browser has no Admin SDK; the only Firebase values are the emulator `demo-` settings | Phase 04 bundle check; ESLint import rule |

The stale-claim window, measured: after `admin revoke`, an
**already-issued** token kept admin read access until it was refreshed
(T15). That is the one-hour worst case ADR-006 describes. The portal
shortens it by refreshing on window focus. **Suspend the account when
access must end at once**, because the rules read the status on every
request.

The Auth emulator does not enforce `revokeRefreshTokens`: a forced refresh
still succeeds there, though without the claim. Forced sign-out on
revocation is therefore a controlled-project check, added to ADR-012 §14.3.

## 4. Results

| Gate | Result |
| --- | --- |
| `npm run lint` | Pass |
| `npm run format:check` | Pass |
| `npm run typecheck` (root and frontend) | Pass |
| `npm run audit:gate` | Pass: 28 advisories, all reviewed; none new |
| `npm run build` | Pass |
| `npm test` (Firestore and Auth emulators) | **212 of 212** |
| `npm run e2e` (production build, emulators, real pop-up sign-in) | **16 of 16** |
| POC-A parity | 1,000 fixtures, 0 mismatches |
| Rules headroom | 29% (gate at least 20%); the rules file is unchanged in Phase 05 |

New tests:

| ID | File | Tests | Covers |
| --- | --- | --- | --- |
| C-S1 | `contract/test/schemas.test.ts` | 3 | Users schema; pending-profile builder (FR-003, ST-D6) |
| F-U3, F-U5 | `lib/session/session-store.test.ts` | 10 | First-sign-in creation, retry, live status, claim refresh, sign-out order, ended session, account switch, role home (FR-002–FR-006, ST-A1–A5) |
| F-U4 | `lib/session/to-profile.test.ts` | 1 | Schema-validated profile mapping (ST-D6) |
| F-C1 | `app/guards.test.tsx` | 25 | 20 direct-URL cases across 6 roles; new account set-up; live approval and suspension; claim revocation; ended session; safe `next` (FR-003, FR-004, FR-006, FR-041) |
| F-I1 | `lib/session/session.integration.test.ts` | +1 | Real client: own pending document only; self-approval, revision, reviewer ID and admin writes denied; listing users denied (FR-002–FR-004) |
| T15 | `scripts/test/accounts.test.ts` | 5 | Operator guards, the CLI refusing without the Auth emulator, demo seed, audited grant, stale claim and revocation (FR-004, FR-046, ST-A4) |
| F-E6–F-E16 | `e2e/auth.spec.ts` | 11 | Reviewer sign-in; session persistence; sign-out; pending to live approval; suspended; reviewer denied admin, admin allowed; account switch; live suspension; claim revocation on focus; cancelled pop-up; axe on 5 pages (FR-002–FR-006, FR-041, NFR-07) |

Existing tests updated for the new behaviour: the landing test (the sign-in
link is now live) and the Phase 04 session integration test (account B now
gets its own pending document instead of "missing").

## 5. Local demonstration (running now)

| Service | Address |
| --- | --- |
| Portal (Vite dev server) | `http://127.0.0.1:5180/` |
| Auth emulator | `127.0.0.1:9099` |
| Firestore emulator | `127.0.0.1:8080` |

Synthetic accounts (`npm run demo:seed`):

| Account | State | Expected landing | Try |
| --- | --- | --- | --- |
| `reviewer.one@example.test` | Active, R01 | `/review` | Open `/admin` (denied); reload (still signed in); open a new tab at `/review` (asks to sign in) |
| `reviewer.two@example.test` | Active, R02 | `/review` | Sign out, sign in as `reviewer.one` (nothing of R02 remains) |
| `pending.reviewer@example.test` | No account document | `/access` "Waiting for approval" | Open `/review`, `/admin`, `/account` (all lead to `/access`) |
| `suspended.reviewer@example.test` | Suspended, R03 | `/access` "Access paused" | — |
| `admin@example.test` | Active, A01, admin claim | `/admin` | Account menu shows "Administrator" |
| Any other `…@example.test` | New | `/access` | Choose "Add new account" in the emulator window |

Steps:

1. Open `http://127.0.0.1:5180/`, select **Sign in with Google**, then
   **Continue with Google**.
2. A window titled "Sign-in with Google.com" opens. This is the Auth
   emulator's simulated Google, not real Google. Click an account from the
   table.
3. To approve a pending account, or to suspend a signed-in one, while
   watching the page change live, run this from `qa/portal`. It writes
   through the emulator's admin REST access and stands in for the Phase 08
   admin page:

   ```bash
   curl -X PATCH -H "Authorization: Bearer owner" -H "Content-Type: application/json" \
     "http://127.0.0.1:8080/v1/projects/demo-draftly-portal/databases/(default)/documents/users/demo-suspended?updateMask.fieldPaths=status" \
     -d '{"fields":{"status":{"stringValue":"active"}}}'
   ```

   Use the document ID `demo-pending` only after that account has signed in
   once.
4. To revoke and re-grant administrator rights, run from `qa/portal`:

   ```bash
   FIRESTORE_EMULATOR_HOST=127.0.0.1:8080 FIREBASE_AUTH_EMULATOR_HOST=127.0.0.1:9099 \
     npm run ops -- admin revoke --project demo-draftly-portal --email admin@example.test
   ```

   Switch to another window and back: the admin page moves to "You don't
   have access". Use `admin grant` to restore it.

To start everything from scratch:

```bash
cd qa/portal
npm run emulators      # terminal 1
npm run demo:seed      # terminal 2
npm run dev            # terminal 3
```

## 6. Engineering decisions

| # | Decision | Reason |
| --- | --- | --- |
| E1 | `browserSessionPersistence` | Shared office computers; reviewed and recommended. The cost is that a new tab needs sign-in again (shown in F-E7). |
| E2 | Listen with `onIdTokenChanged`, not `onAuthStateChanged` | Claim changes arrive with token refreshes without re-creating the session |
| E3 | Refresh the token on focus (once a minute) and on status change | Shortens the stale-claim window without polling or Firestore reads |
| E4 | The client creates its own pending `users` document on first sign-in | Matches the existing create rule; no server code needed; created exactly once |
| E5 | One role-aware `AppShell` for now | The admin sidebar is part of the Phase 08 admin pages |
| E6 | Reviewer and admin homes show access confirmation only | Their real content (queue, dashboards) belongs to Phases 07 and 08 |
| E7 | End-to-end tests drive the emulator's real Google pop-up and run serially | Tests the real sign-in path rather than a test-only hook; the tests share accounts |
| E8 | Admin rights are granted and revoked only by the CLI, never from the portal | ADR-006; a browser cannot grant itself the claim |

## 7. Limitations

- **Real Google OAuth** (consent screen, authorised domains, actual
  revocation) is untested until the controlled cloud project (ADR-012 §14.3).
- **Refresh-token revocation** is not enforced by the Auth emulator, so the
  "forced sign-out on revoke" path is verified only in the cloud.
- **Approving and suspending reviewers** is done through the operator or
  emulator tools in this phase. The admin UI for it is Phase 08 (P13).
- **Session persistence** means each new tab must sign in. If lawyers find
  this disruptive during the pilot, it can be revisited with a recorded
  decision.
- **Sign-in in the emulator** uses unsigned test tokens. No security claim is
  made from it about production tokens.
- **Browser coverage:** the end-to-end tests run on Chromium only; Firefox
  and WebKit are added in Phase 09.

## 8. Recommendations for Phase 06

1. **Import script:** turn `build.py` output into datasets, questions and
   agent notes, keeping all identifiers and hashes, with idempotent reruns
   (FR-044, FR-045).
2. **Corpus delivery:** build the `CorpusSource` interface with the
   Firestore fallback, and the static option if D1 is approved.
3. **Read schemas:** add Zod schemas for question and assignment documents
   to `contract`.
4. **Push and watch CI:** with your approval, push the six local commits
   (Phases 03 to 05) and confirm the GitHub workflow passes.
