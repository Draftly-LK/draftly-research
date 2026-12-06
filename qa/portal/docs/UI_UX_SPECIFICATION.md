# Legal QA review portal: UI/UX specification

| Field | Value |
| --- | --- |
| Status | Phase 03 proposal for approval. No frontend code exists yet. |
| Date | 2026-12-06 |
| Baseline | `SRS.md` v0.1, legacy workspace `qa/application/` (behaviour to preserve), `DESIGN_SYSTEM.md` |
| Engineering design | `ARCHITECTURE.md` ADR-011 (routing, state, data access, caching) |

The portal is a work tool for lawyers reading long legal text. Every screen
should help a reviewer read, judge and record a decision with as little
navigation as possible. Every annotation control and research rule in the
legacy workspace is kept (§10). The new elements are trusted identity,
central saving, submission integrity and administration.

Wireframes are low fidelity and show structure, not final visuals.
Acceptance criteria (AC) are numbered per page and map to SRS IDs.

## 1. Principles

1. **Reading comes first.** Prose is 16px and at most 72 characters wide.
   The panes scroll independently, and the workspace has no decoration.
2. **Nothing is lost silently.** A reviewer always knows whether work is
   saved, saving, failed, offline or conflicting (NFR-04, FR-033, FR-036).
3. **The legacy research semantics stay exact.**
   - Same fields, labels and guide wording.
   - Same validation messages and their order (VAL-01 to VAL-06).
   - Same evidence behaviour.
   - Agent assessments are not shown (FR-025, LQ-06).
4. **Access is explicit.** Each state (pending, suspended, revoked, expired)
   has its own screen with a plain explanation (FR-006).
5. **Keyboard and screen-reader use come first.** Targets WCAG 2.2 AA
   (NFR-07).
6. **Firestore reads are spent deliberately.** The quota is shared by all
   reviewers (NFR-11; ADR-011).

## 2. Information architecture and routes

| ID | Route | Page | Who can open it | Layout | Main SRS IDs |
| --- | --- | --- | --- | --- | --- |
| P01 | `/` | Landing | Everyone | Public | FR-001 |
| P02 | `/sign-in` | Google sign-in | Signed out | Public | FR-002, FR-006 |
| P03 | `/access` | Pending approval / suspended | Signed in, not active | Access | FR-003, FR-004, FR-006 |
| P04 | `/denied`, `/session`, `*` | Access denied, session expired, not found, service problem | Everyone | Access | FR-005, FR-006, NFR-13 |
| P05 | `/review` | Reviewer dashboard | Active reviewer | Reviewer | FR-010, FR-011, FR-016 |
| P06 | `/review/:datasetVersion/:questionId` | Annotation workspace | Active assignee | Workspace | FR-012–FR-015, FR-030–FR-038 |
| P07 | (pane in P06) `?source=<sectionId>` | Evidence and statute viewer | Active assignee | Workspace | FR-020–FR-025 |
| P08 | (dialogs and mode in P06) | Submit confirmation and submitted read-only view | Active assignee | Workspace | FR-034, FR-035, FR-037 |
| P09 | `/history` | Review history | Active reviewer | Reviewer | FR-016, FR-038 |
| P10 | `/guide` | Annotation guidelines | Active users (also as a dialog in P06) | Reviewer | FR-014 |
| P11 | `/account` | Account, privacy and licences | Signed in | Reviewer or Access | FR-005, NFR-03 |
| P12 | `/admin` | Admin dashboard | Admin | Admin | FR-041 |
| P13 | `/admin/reviewers` | Reviewer approval and suspension | Admin | Admin | FR-003, FR-004, FR-046 |
| P14 | `/admin/assignments` | Assignment management | Admin | Admin | FR-040, FR-046 |
| P15 | `/admin/exports` | Research exports | Admin | Admin | FR-042, FR-043 (D11) |
| P16 | `/admin/datasets` | Dataset versions (Phase 08) | Admin | Admin | FR-044, FR-045 |
| P17 | `/admin/audit` | Audit history (Phase 08) | Admin | Admin | FR-046 |

Navigation by role (UI enhancement, 2026-12-06: one sidebar for every
signed-in page, replacing the top navigation and the separate admin
sidebar):

- **Reviewer:** the "Workspace" group with Reviews, History and Guide, then
  the account menu at the bottom of the sidebar (Account, Sign out).
- **Admin:** the "Workspace" group, plus an "Administration" group with
  Overview, Reviewers, Assignments, Datasets, Audit history and Exports.
  Admin links keep the chosen `?dataset=`.
- One person can hold both roles only under the conflict-of-interest
  protocol (SRS §3). Their reviewer work remains isolated.

### 2.1 Signed-in shell

Every signed-in page (P05 to P17) uses one layout: a navy sidebar, a 56px
header with breadcrumbs, and the page.

```text
┌ sidebar 248px ───────┬ header 56px: Workspace › Reviews › M047-Q01 ───────┐
│ [logo] Draftly   [‹] │                                                      │
│ WORKSPACE            │  page content (grows when the sidebar collapses)     │
│ ▣ Reviews            │                                                      │
│ ▣ History            │                                                      │
│ ▣ Guide              │                                                      │
│ ADMINISTRATION       │                                                      │
│ ▣ Overview …         │                                                      │
│ ──────────────────── │                                                      │
│ (R01) R01 Reviewer ⇕ │                                                      │
└──────────────────────┴──────────────────────────────────────────────────────┘
```

- **Collapse:** the logo and the collapse button share the brand row,
  which lines up with the header. Collapsed, the sidebar is 64px with icons
  only, and the expand button sits on the sidebar edge. Each collapsed
  link keeps its name (`aria-label`) and shows a tooltip on hover and on
  keyboard focus. The width change takes 200ms and is off for reduced
  motion.
- **Preference:** the choice is kept in `localStorage` under
  `draftly.sidebar` (`collapsed` or `expanded`). It is a display setting
  only; no review content is stored there.
- **Active page:** the current link has `aria-current="page"` and the
  selected background.
- **Below 1024px:** there is no sidebar. The header shows an "Open
  navigation" button, the logo and the breadcrumbs, and the navigation
  opens as a left drawer (modal dialog "Navigation") with the same groups
  and the account menu. Esc or choosing a link closes it, and focus
  returns to the button. The account menu renders inside the drawer,
  because the modal dialog makes the rest of the page inert.
- **Workspace:** P06 measures its breakpoints from the content area, not
  the window: the queue is inline from 1280px of content and the evidence
  pane from 1040px. With the sidebar expanded that is a 1528px and a
  1288px window; collapsed, 1344px and 1104px (§7).

## 3. Global states

These states are shared by every page. Each page section says which apply.

### 3.1 Access states (route guards)

| State | Trigger | What the user sees |
| --- | --- | --- |
| ST-A1 Signed out | No Firebase session | Redirect to `/sign-in?next=<path>`; after sign-in, return to `next` only if it is a portal path |
| ST-A2 Pending | `users/{uid}.status == 'pending'`, or no user document yet (created on first sign-in) | P03 pending view |
| ST-A3 Suspended | `status == 'suspended'` (live listener) | P03 suspended view. An open workspace with unsaved text stays, reduced (Phase 08, SECURITY.md S30): the question, facts, claims, citations, question list and statute text are removed; the reviewer's own fields stay read-only with a plain-text copy of the unsaved input and "Copy unsaved changes"; nothing is written. Banner: "Your access has been paused. Nothing more can be saved." |
| ST-A4 Not authorised | Route needs admin; or a question without an active assignment | P04 "You don't have access to this page" with a link to the dashboard (FR-006) |
| ST-A5 Session expired | Token refresh fails, or a write returns `unauthenticated` | Modal "Your session ended". Re-sign-in keeps the current page and any unsaved text in memory, then retries the pending save. As built in Phase 09: no modal. The sign-in page opens and says the unsaved changes are kept in this tab; after signing in with the same account, reopening the question restores and saves them, or opens the conflict view if the review changed meanwhile. Another account discards them. |
| ST-A6 Assignment revoked | The assignment's `active` becomes false while open | The same reduced view as ST-A3 with the notice "This question is no longer assigned to you. Your saved work is kept." (SRS §6). Since Phase 08 the question content is removed too. If the assignment listener is refused instead, the notice reads "Your access to this question could not be confirmed. Nothing more can be saved here." |

### 3.2 Data states (every data region)

| State | Presentation |
| --- | --- |
| ST-D1 Loading | Skeleton shaped like the content. After 10 seconds, also "Still loading…" with Retry. |
| ST-D2 Empty | `EmptyState` with a reason and the next step, e.g. "No questions are assigned to you yet. The research team will assign them." |
| ST-D3 Error | `ErrorState` with a plain message, Retry, and a reference code (the Firebase error code; no tokens or text from the review) |
| ST-D4 Offline | A slim banner "You're offline. Changes will save when the connection returns." It describes real behaviour: queued writes are not "saved" until acknowledged (§3.3). |
| ST-D5 Service limit | On `resource-exhausted`: "The review service has reached its daily limit. Your unsaved text is kept on this page; copy it before closing." (R1, NFR-11) |
| ST-D6 Malformed data | A document fails the contract's schema check: an error state for that item only, logged without content |

### 3.3 Review save states (`SaveStatus`, FR-033, NFR-04, NFR-06)

| State | Icon and text | Meaning |
| --- | --- | --- |
| SV-0 Clean | `CircleCheck` "Saved 14:32" | The server acknowledged the last write; the time comes from the server `updatedAt` |
| SV-1 Unsaved | `Pencil` "Unsaved changes" | Local edits not yet sent; the debounce (2s) or minimum interval (15s) is running (D3) |
| SV-2 Saving | `LoaderCircle` "Saving…" | Write in flight |
| SV-3 Failed, retrying | `TriangleAlert` "Not saved. Retrying in 8s" plus "Retry now" | Backoff 2s, 4s, 8s, 16s, 30s, then every 30s |
| SV-4 Offline | `CloudOff` "Offline: not saved" | No connection; the write is queued in memory |
| SV-5 Conflict | `GitCompareArrows` "Changed elsewhere" | A newer revision arrived while local edits exist (§4 F4) |
| SV-6 Submitted | `Lock` "Submitted 15:02, read-only" | Terminal state (FR-035) |

The status is announced politely (`aria-live="polite"`), and only on state
changes, never per keystroke. "Saved" appears only after server
acknowledgement, never optimistically.

### 3.4 Unsaved-change protection (D3, FR-038)

The following actions flush pending edits first and wait for the
acknowledgement:

- leaving a question (next, previous, or picking from the queue)
- opening another route
- signing out

If the flush fails, a dialog offers "Stay and retry" or "Leave without
saving", and spells out the consequence. `beforeunload` warns while state
is SV-1 to SV-5.

**Explicit save:** a "Save" button in the toolbar and `Ctrl/⌘+S` save
immediately.

**No local copies:** review text is never written to `localStorage` or
IndexedDB. This matches FR-005 and suits shared computers. Unsaved text
lives only in memory (NFR-06: no offline guarantee).

## 4. User flows

### F1 First sign-in to first review

```text
Landing ──"Sign in with Google"──▶ Google consent ──▶ user doc exists?
   no ──▶ create users/{uid} {status: pending} ──▶ P03 Pending ("We'll email you when approved" is NOT promised; see OQ-04)
   yes, pending/suspended ──▶ P03
   yes, active ──▶ next? ──▶ P05 Dashboard ──"Resume"/"Start"──▶ P06 Workspace
```

### F2 Annotate (autosave)

```text
edit field ─▶ SV-1 ─(2 s idle, ≥15 s since last automatic save)─▶ SV-2 ─ack─▶ SV-0
                                     │                                └─error─▶ SV-3 ─retry─▶ SV-2
blur / navigate / Save / submit ─────┘ (immediate flush)          offline ─▶ SV-4 ─online─▶ SV-2
```

### F3 Submit (FR-032, FR-034)

```text
"Submit review" ─▶ contract.validation() ── message? ─▶ show legacy message, focus first problem, mark items
                                         └─ ok ─▶ Confirm dialog (summary) ─▶ flush save ─▶ batch {review→submitted, audit}
                                                         ├─ success ─▶ SV-6 read-only, toast "Review submitted", progress +1
                                                         └─ failure ─▶ re-read review: submitted with my revision? treat as success (idempotent retry)
                                                                       else error with Retry; nothing marked submitted locally
```

### F4 Conflicting edit (FR-036)

```text
local edits pending AND listener receives revision > base
 ─▶ SV-5 banner: "This review was changed in another tab or device at 14:40."
     [Compare]  side-by-side list of fields that differ (mine / latest)
     [Use latest]  discard my unsaved edits, load latest (my text shown in Compare for copying first)
     [Keep mine]   explicit overwrite: writes my version as revision latest+1 (logged in the UI as an override)
 No automatic merge; no silent overwrite. A rules-rejected stale write also leads here.
```

### F5 Suspension or revocation during work

Covered by ST-A3 and ST-A6: the workspace becomes read-only at once, and
unsaved text stays on screen for copying.

### F6 Admin approves a reviewer (FR-003, FR-004, FR-046)

```text
P13 Pending list ─▶ "Approve" ─▶ dialog: pseudonymous reviewer ID (suggested next free, e.g. R08; editable, unique check)
   ─▶ one batch: users/{uid} {status: active, reviewerId, statusRevision+1} + audit user__{uid}__{rev} ─▶ row moves to Active
```

### F7 Admin assigns questions (FR-040)

```text
P14 ─▶ choose dataset version ─▶ choose reviewer(s) ─▶ paste question IDs or pick from table ─▶ preview (new / already assigned / unknown IDs)
   ─▶ "Assign n questions" ─▶ one batch per assignment (assignment + audit), sequential with a progress bar,
      because each assignment's rule checks use ~5 lookups and a batch allows 20 ─▶ summary (created / skipped / failed with reasons)
```

### F8 Export (FR-042, FR-043)

The tested route today is the operator CLI (`draftly-portal-ops export`).
Whether P15 also offers a browser export is decision D11 (§5 P15).

## 5. Pages

### P01 Landing `/` (FR-001)

UI enhancement (2026-12-06): P01 and P02 share one split-screen layout.
The left side (about 58%) is a law photograph under a navy overlay, with
the brand and the headline. The right side (about 42%) holds the sign-in
panel. Below 1024px the image becomes a short band above the panel.

```text
┌ image + navy overlay (58%) ──────────────┬ sign-in panel (42%) ─────────┐
│ [logo] Draftly | Research                │        (logo in circle)      │
│                                          │        RESEARCH PORTAL       │
│                                          │     Welcome to Draftly.      │
│                                          │  Sign in to access your      │
│ Building trust in legal intelligence.    │  legal research workspace.   │
│ A dedicated research workspace for legal │ [ G  Continue with Google ]  │
│ professionals to review statutory        │ 🔒 Approved reviewers only    │
│ answers and supporting legal evidence.   │ invitation and access note   │
│                                          │ Your data: privacy notice    │
│                                          │ No legal advice notice       │
└──────────────────────────────────────────┴ Fonts and licences ──────────┘
```

On P01 the panel is the same as on P02, except that a signed-in user sees
"Go to your workspace" instead of the Google button and is not
redirected.

| AC | Criterion | SRS |
| --- | --- | --- |
| P01-1 | The page renders without sign-in and makes no Firestore request (checked in the network log) | FR-001 |
| P01-2 | Shows research purpose, invitation and approval, privacy notice link and Google sign-in; contains no legal-advice claims | FR-001, NFR-03 |
| P01-3 | Signed-in active users who open `/` see a "Go to your workspace" link and are not auto-redirected (so the landing stays reachable) | FR-005 |
| P01-4 | The final wording of the privacy notice comes from the research lead. A placeholder blocks release until LQ-08 is resolved. | LQ-08 |

### P02 Sign-in `/sign-in` (FR-002, FR-006)

The split-screen layout of P01 (above). The panel's `h1` is "Welcome to
Draftly.", and errors appear under the Google button in a `role="alert"`
region. The Google "G" mark is an SVG asset (`assets/google-g.svg`), so
its brand colours stay out of component code.

| AC | Criterion | SRS |
| --- | --- | --- |
| P02-1 | Google sign-in through Firebase Auth. There is no email or password form and no editable reviewer-ID field. | FR-002 |
| P02-2 | Cancel or close of the pop-up leaves the page usable with "Sign-in was cancelled. You can try again." | FR-002, FR-006 |
| P02-3 | A blocked pop-up falls back to redirect sign-in | FR-006 |
| P02-4 | After success, the user goes to `next` (portal paths only) or `/review`, and access-state guards apply | FR-002, FR-003 |
| P02-5 | Auth errors show a plain message plus a code (e.g. `auth/network-request-failed`), never raw stack traces | FR-006, NFR-13 |

### P03 Access `/access` (FR-003, FR-004, FR-006)

```text
┌──────────────────────── centred card ────────────────────────┐
│ (Clock icon)  Waiting for approval                           │
│ You're signed in as a•••@gmail.com. The research team        │
│ approves each reviewer before questions are assigned.        │
│ Nothing else is needed from you now.                         │
│ [Sign out]   [Use another account]                           │
└──────────────────────────────────────────────────────────────┘
Suspended variant: (Lock icon) "Access paused". "Your access to the review portal is paused.
Your submitted reviews are kept. Contact the research team if you think this is a mistake."
```

| AC | Criterion | SRS |
| --- | --- | --- |
| P03-1 | A pending or suspended user can see only their own access status and sign out; direct navigation to any protected route lands here | FR-003 |
| P03-2 | Status changes are live: when an admin approves, the page moves to the dashboard without a reload (listener on own user doc) | FR-003, FR-004 |
| P03-3 | The email is partly masked on screen | NFR-03 |

### P04 Access denied, session, not found and service pages

| Variant | Text (summary) | Actions |
| --- | --- | --- |
| Denied | "You don't have access to this page." | Go to dashboard |
| Session expired | "Your session ended. Sign in again to continue; unsaved text on this page is kept." | Sign in again (modal; ST-A5) |
| Not found | "This page doesn't exist." | Go to dashboard |
| Service problem | "We can't reach the review service right now." plus error code | Retry, Contact the research team |
| Quota | ST-D5 wording | Copy guidance |

AC P04-1 (FR-006): every variant has a heading, a plain cause, one main
action and no restricted data. The 404 and denied pages are deliberately
indistinguishable for questions the user is not assigned, so they don't
reveal whether a question exists.

### P05 Reviewer dashboard `/review` (FR-010, FR-011, FR-016)

```text
┌ ReviewerShell: Draftly|Research   Dashboard  History  Guide        [R07 ▾] ┐
├──────────────────────────────────────────────────────────────────────────┤
│ Your reviews                                     Dataset: sqa1-…-g1       │
│ ┌ Progress ─────────────────────────────┐  ┌ Continue ───────────────────┐ │
│ │ 3 / 10 submitted   ▓▓▓░░░░░░░         │  │ M012-Q03  Draft · saved 14:32│ │
│ │ 2 drafts · 5 not started               │  │ [Resume review]  (primary)   │ │
│ └───────────────────────────────────────┘  └─────────────────────────────┘ │
│ Find a question [ search by ID or topic ]   Show: (All) Not started Draft Submitted │
│ ┌──────────┬───────────────────────────────────────┬──────────┬──────────┐ │
│ │ ID       │ Question (first line)                  │ Status   │ Updated  │ │
│ │ M001-Q01 │ Whether a deed of gift requires…       │ ✓ Submitted │ 2 Dec │ │
│ │ M012-Q03 │ Can the lessee…                        │ ✎ Draft  │ 14:32    │ │
│ │ M020-Q02 │ …                                      │ ○ Not started │ —   │ │
│ └──────────┴───────────────────────────────────────┴──────────┴──────────┘ │
└──────────────────────────────────────────────────────────────────────────┘
```

| AC | Criterion | SRS |
| --- | --- | --- |
| P05-1 | Lists only the user's active assignments for the active dataset version. Search covers ID and question text, as legacy does. | FR-010 |
| P05-2 | Progress counts submitted out of assigned for this dataset version and batch (e.g. 3/10), not out of 144, and is correct after reload | FR-011 |
| P05-3 | Status per row: not started, draft or submitted, each with icon plus text; drafts show the server save time | FR-010, NFR-07 |
| P05-4 | "Continue" resumes `users/{uid}.lastQuestion` if it is still assigned and active; otherwise the first unsubmitted assignment | FR-016 |
| P05-5 | Status filter (All, Not started, Draft, Submitted) persists in the URL query | FR-016 |
| P05-6 | Empty state when nothing is assigned; revoked assignments are not listed here (they appear in History) | FR-010 |
| P05-7 | Status comes from the two live listeners (assignments, reviews). Question text, needed for the row and for search, comes from the assigned question documents, read once per session (about 1 read per assignment) and cached for the session; the workspace reuses them. No schema change. | NFR-11 |

### P06 Annotation workspace `/review/:datasetVersion/:questionId`

Desktop at 1280px or wider has three panes. The reading pane scrolls
independently and its prose is at most 72 characters wide.

```text
┌ ReviewerShell ───────────────────────────────── SaveStatus: ✓ Saved 14:32 · [Save] ┐
├ Queue (280) ──────┬ Reading ───────────────────────────────────┬ Evidence (≈440) ──────┤
│ Questions          │ ◀ Previous   Question 4 of 10   Next ▶      │ Cited provisions (6)  │
│ [find…]            │ M012-Q03 · 2019-04-01                       │ ┌──────────────────┐  │
│ 3 / 10 submitted   │ # Scenario                                   │ │ Prescription Ord.│  │
│ ▓▓▓░░░░            │ prose…                                       │ │ s. 3  (link)     │  │
│ ─────────────────  │ ## Question                                  │ │ "excerpt…"       │  │
│ ✓ M001-Q01  …      │ prose…                                       │ │ (Essential)(Supp)│  │
│ ✎ M012-Q03  … ◀    │ ## Facts added by the research team         │ │ (Not needed)     │  │
│ ○ M020-Q02  …      │ • fact…                                      │ │ [Suggest a change]│ │
│                    │ ## Proposed answer                           │ └──────────────────┘  │
│                    │ ### Issue          [Suggest a change]        │ …                     │
│                    │ prose…                                       │                       │
│                    │ ▸ Claims and citations (3)                   │                       │
│                    │ ### Rule / Application / Conclusion (same)   │                       │
│                    │ ## Missing authorities  [+ Add missing authority]                    │
│                    │ ## Review decision                           │                       │
│                    │ Can statutes alone answer the question? [▾]  │                       │
│                    │ Verdict [▾]                                  │                       │
│                    │ Suggestion or unresolved issue [textarea]    │                       │
│                    │ validation message (role=status)             │                       │
│                    │ [Submit review] (primary)                    │                       │
└────────────────────┴──────────────────────────────────────────────┴───────────────────────┘
```

Narrower layouts, using the legacy breakpoints:

- **1040px to 1279px:** the queue collapses to a 56px rail. "Questions"
  opens it as a left drawer. Built in Phase 09; the rail also shows
  submitted out of assigned.
- **Below 1040px:** the evidence pane becomes a right drawer. "Citations"
  opens it, as in legacy.
- **Below 700px:** a single column. Queue and evidence are drawers. The
  toolbar is sticky, with Previous, Next, Questions, Citations and
  SaveStatus.

Content and controls. These are kept exactly from legacy `app.js`, with
their labels:

| Region | Elements | Legacy source |
| --- | --- | --- |
| Header line | Question ID · matter reference date, falling back to session | `renderQuestion` eyeline |
| Scenario | H1 "Scenario"; it receives focus after navigation | same |
| Question | H2 "Question" | same |
| Added facts | H2 "Facts added by the research team", a list, shown only if any exist | same |
| Proposed answer | For Issue, Rule, Application and Conclusion: heading, unaltered text, a "Suggest a change" button that reveals "Suggestion for issue" (etc.), and "Claims and citations (n)" with citation links that open the source | `answerPart` |
| Missing authorities | Each entry: "Citation, if known" input and "What does it support?" textarea, with Remove; then "Add missing authority" | `drawMissing` |
| Review decision | "Can statutes alone answer the question?" (Yes, No, Unsure); "Verdict" (Approve, Needs changes, Unsure); "Suggestion or unresolved issue", shown when there is a note or the verdict is Needs changes or Unsure; "Submit review" | `renderQuestion` |
| Evidence list | For each citation, in legacy order: citation link, excerpt, label toggle (Essential, Supporting, Not needed; pressing the chosen label again clears it), "Suggest a change" revealing "Suggestion for [citation]". Zero-citation text: "The draft has no cited provisions. Add any missing authority in the question." | `showEvidence` |
| Validation | Legacy messages, in legacy order, from `contract.validation()` | `review.js` |

Additions beyond legacy:

- The toolbar Save button and `SaveStatus`.
- A confirmation dialog before submit.
- Inline markers on the items a validation message refers to: unlabelled
  citations without a suggestion, and missing authorities with an empty
  reason.
- A "How to review" button that opens the guide dialog, as legacy does.

| AC | Criterion | SRS |
| --- | --- | --- |
| P06-1 | Question, scenario, date (or session fallback), added facts, IRAC text, claims and citation links match the dataset exactly; nothing is editable | FR-012, FR-013 |
| P06-2 | The versioned guide is reachable from the workspace, and the review records `guidelineVersion` | FR-014 |
| P06-3 | Every core action works at 1280px, 1040px, 700px and 360px widths, and with keyboard only, without losing draft text when panes open or close | FR-015, NFR-07, NFR-08 |
| P06-4 | All review fields from SRS §5 can be entered, edited, cleared and recovered after reload from the saved draft | FR-030, FR-031, FR-033 |
| P06-5 | Autosave follows D3: 2s debounce, at most one automatic save per 15s, immediate flush on blur, navigation, Save and submit. "Saved" only after server acknowledgement. | FR-033, NFR-06, NFR-04 |
| P06-6 | A simulated failed save is never reported as saved; retry behaviour follows SV-3 | FR-033, NFR-04 |
| P06-7 | Submit runs `contract.validation()`. Each of VAL-01 to VAL-06 shows its legacy message and focuses the first offending control. A valid submit opens the confirmation dialog. | FR-032 |
| P06-8 | A confirmed submit writes review and audit atomically. It appears once, and a network retry never duplicates it (F3). | FR-034, NFR-04 |
| P06-9 | A conflicting edit follows F4: shown, comparable, never silently overwritten | FR-036 |
| P06-10 | Unsaved-change protection follows §3.4 for navigation, sign-out and tab close | FR-038 |
| P06-11 | Revoked, suspended and expired states follow ST-A3, ST-A5 and ST-A6 | FR-003, FR-004, FR-006 |
| P06-12 | No agent label, rationale, verifier note, blocker or research status appears anywhere, before or after submission (LQ-06 default deny) | FR-025, FR-037 |
| P06-13 | Opening a question costs no extra Firestore read when the dashboard has already cached it (at most 1 read otherwise); the review comes from the existing listener | NFR-11 |
| P06-14 | `lastQuestion` is written at most once per question opened, and not while the review is unchanged | FR-016, NFR-11 |

### P07 Evidence and statute viewer (pane of P06; FR-020 to FR-024)

```text
┌ Evidence pane: Statute source ─────────────────────────┐
│ [◀ Back to citations]                                   │
│ Prescription Ordinance                                  │
│ consolidated edition · LawNet          [Open source ↗]  │
│ Act contents [ 3  Possession for ten years      ▾ ]     │
│ ### s. 3 · Possession for ten years                     │
│ ⚠ This edition does not establish the wording in force │
│   on 2019-04-01.                     (consolidated only)│
│ ⚠ The cited subsection could not be highlighted exactly.│
│ body text … ▌highlighted pinpoint▐ … (mark + underline) │
│ ### Recorded amendments                                 │
│ • Act No. 2 of 1889 · 1889 · amended  (link)            │
│ • Act No. X · 19xx  Amendment text unavailable in this  │
│   corpus.                                               │
│ [Open principal Act]  (amendments only)                 │
└─────────────────────────────────────────────────────────┘
```

| AC | Criterion | SRS |
| --- | --- | --- |
| P07-1 | Every generated citation is listed, including those reached only through claims. Question-specific IDs are preserved. | FR-020 |
| P07-2 | Opening a citation shows the exact section, edition and publisher, the original source URL when available (`rel="noopener noreferrer"`), and the act contents selector | FR-021 |
| P07-3 | Highlighting uses the legacy rule: pinpoint text, then excerpt, highlighted only when the match is unique; otherwise "The cited subsection could not be highlighted exactly." | FR-022 |
| P07-4 | Consolidated-edition warning, amendment events with links or "Amendment text unavailable in this corpus.", linked amending sections, and "Open principal Act" behave as legacy | FR-023 |
| P07-5 | A load failure shows "Source text could not be loaded." with Retry and Back. A slow response for an earlier citation never replaces the current one (request ticket). | FR-024 |
| P07-6 | Back returns focus to the citation that opened the source; the section heading receives focus when a source opens | NFR-07 |
| P07-7 | The source location is in the URL (`?source=`), so Back and Forward and reload restore the pane | FR-015 |
| P07-8 | Statute files come from the D1 corpus source. Until D1 is approved, the Firestore fallback is used behind the same interface (ADR-011). | FR-021, D1 |

### P08 Submit confirmation and submitted read-only view (FR-034, FR-035, FR-037)

```text
┌ Dialog: Submit this review? ───────────────────────────┐
│ M012-Q03                                                │
│ Verdict: Needs changes · Statutes alone: No              │
│ Citations labelled: 5 of 6 · Suggestions: 3 · Missing: 1 │
│ ⚠ Submitted reviews can't be changed or withdrawn.      │
│ [Keep editing]                     [Submit review]      │
└─────────────────────────────────────────────────────────┘
Read-only mode: all controls disabled (not hidden), values shown as text, banner
"Submitted 15:02. This review is final." No agent notes (LQ-06); a muted line:
"Research notes are not shown in this study phase."
```

| AC | Criterion | SRS |
| --- | --- | --- |
| P08-1 | The dialog summarises the decision; focus starts on "Keep editing" | FR-034, NFR-07 |
| P08-2 | After submission nothing can be edited, and the UI offers no edit, delete or reopen action | FR-035, LQ-07 |
| P08-3 | Submitted time is the server time; progress updates without a reload | FR-034, FR-011 |
| P08-4 | The read-only view prints cleanly (DESIGN_SYSTEM §7.5) | FR-014 |

### P09 Review history `/history` (FR-016, FR-038)

```text
Review history                                    [Download my submitted reviews ▾] (JSON / CSV, P1)
Filter: (All) Drafts  Submitted  No longer assigned      Dataset [sqa1-…-g1 ▾]
┌──────────┬──────────────────────┬──────────────┬─────────────┬────────────┐
│ ID       │ Verdict              │ Status       │ Submitted    │            │
│ M001-Q01 │ Approve              │ ✓ Submitted  │ 2 Dec 10:14 │ [Open]     │
│ M030-Q01 │ —                    │ 🔒 No longer assigned (draft kept) │ — │ [View] │
└──────────┴──────────────────────┴──────────────┴─────────────┴────────────┘
```

| AC | Criterion | SRS |
| --- | --- | --- |
| P09-1 | Lists only the user's own reviews, from the existing reviews listener, with no extra reads | FR-016, NFR-11 |
| P09-2 | Revoked assignments with retained drafts are shown read-only and labelled (SRS §6) | FR-016 |
| P09-3 | Optional own export (P1): `contract.exportV1` and `toCsv` over the user's submitted reviews, with legacy file names; scoped to their own records | FR-038 |

### P10 Annotation guidelines `/guide` (FR-014)

The content is the legacy guide (`qa/application/index.html`, `#guide`),
word for word, as guideline version 1:

- the introductory paragraph
- the Essential, Supporting and Not needed definitions
- the "Suggest a change" and "Add missing authority" guidance
- the three practice examples
- the verdict guidance

It is stored in `contract` as versioned data, so the dialog and the page
cannot drift apart.

| AC | Criterion | SRS |
| --- | --- | --- |
| P10-1 | The text equals guideline v1 exactly (a test compares it with the legacy source) | FR-014, LQ-01 |
| P10-2 | The page shows "Guideline version 1" and a Print button; the printout contains only the guide | FR-014 |
| P10-3 | Any change needs a new guideline version approved by the legal and research lead | LQ-01 |

### P11 Account `/account` (FR-005, NFR-03)

The page shows:

- a "Close" button (accessible name "Close account page") that returns to
  the previous page, or to the user's home page when `/account` was opened
  directly
- name and email from Google, visible only to the user and admins
- the reviewer ID, or "assigned after approval"
- the account status
- a "Sign out" button
- a "Sign out of all devices" link to the Google account page (Firebase
  cannot revoke other sessions on Spark; this is stated plainly)
- the privacy notice link
- "About and licences": the portal version, IBM Plex Sans and Source
  Serif 4 OFL 1.1 notices, and the third-party notices

AC P11-1 (FR-005): sign-out clears Firestore listeners, the query cache and
in-memory review state, then terminates the Firestore instance. Account B,
signing in on the same tab or browser afterwards, sees none of account A's
queue, drafts or notes (Playwright test U-E7).

### P12 Admin dashboard `/admin` (FR-041)

```text
┌ AdminShell (navy sidebar: Dashboard · Reviewers · Assignments · Exports) ────────────────┐
│ Research progress                           Dataset [sqa1-…-g1 ▾]   Updated 14:50 [↻]  │
│ ┌ Assigned 150 ┐ ┌ Submitted 61 ┐ ┌ Drafts 23 ┐ ┌ Not started 66 ┐ ┌ Pending approvals 2 ┐│
│ By reviewer                                                                            │
│ ┌──────┬──────────┬───────────┬────────┬─────────────┐                                 │
│ │ R01  │ assigned │ submitted │ drafts │ last activity│  [View]                        │
│ └──────┴──────────┴───────────┴────────┴─────────────┘                                 │
│ By question (on demand): [Load question coverage] → submitted reviews per question     │
└────────────────────────────────────────────────────────────────────────────────────────┘
```

| AC | Criterion | SRS |
| --- | --- | --- |
| P12-1 | Totals and per-reviewer counts use Firestore `count()` aggregation queries; refreshed on demand, not live | FR-041, NFR-11 |
| P12-2 | Drafts and submissions are counted separately; totals reconcile with fixtures | FR-041 |
| P12-3 | Question coverage loads only when asked, paginated 50 at a time | NFR-11 |
| P12-4 | Ordinary reviewers cannot load any admin route or query (rules-tested in T1 and T2; UI guard in addition) | FR-041 |
| P12-5 | No agent assessments or research status are shown (FR-025); question selection by research status waits for LQ-02 | FR-025, LQ-02 |

As built in Phase 08, the tiles are Active assignments, Submitted reviews,
Drafts, No review yet, Revoked assignments and Pending approvals. "No
review yet" replaces "Not started": it counts assignments, active or
revoked, with neither a draft nor a submission, because the counts come
from `count()` over all assignments and reviews of the version. The
sidebar reads Overview, Reviewers, Assignments, Datasets, Audit history,
Exports.

### P13 Reviewers `/admin/reviewers` (FR-003, FR-004, FR-046)

The page has three tabs: Pending (n), Active and Suspended. Each row shows
email, name, reviewer ID, status and created date. The actions are:

- Approve: dialog with the reviewer ID (F6)
- Suspend: requires a reason
- Reactivate

| AC | Criterion | SRS |
| --- | --- | --- |
| P13-1 | Each change is one batch with its audit event (rules-enforced); the UI shows the result or the rule error | FR-004, FR-046 |
| P13-2 | Reviewer IDs are unique: checked against existing IDs before writing, and immutable once set (rules) | FR-002, FR-004 |
| P13-3 | The admin claim cannot be granted here. The page states that admin rights are set by the operator. | FR-004 |
| P13-4 | Suspension takes effect on the reviewer's next request; their open workspace becomes read-only (ST-A3) | FR-004 |

### P14 Assignments `/admin/assignments` (FR-040, FR-046)

```text
Dataset [sqa1-…-g1 ▾]   Reviewer [R07 ▾]
Add questions: [ paste IDs: M001-Q01, M012-Q03 … ]  or  [Choose from list]
Preview: 12 new · 3 already assigned (skipped) · 1 unknown ID (M999-Q01)
[Assign 12 questions] → progress 7/12 …
Current assignments for R07: table (ID, status, assigned date, [Revoke])
```

| AC | Criterion | SRS |
| --- | --- | --- |
| P14-1 | Assignment keys are deterministic, so duplicates are rejected and shown as "already assigned" | FR-040 |
| P14-2 | Each assignment is written with its audit event, one batch each, with a progress bar and a final summary | FR-040, FR-046 |
| P14-3 | Revoke asks for confirmation; the reviewer's draft or submission is kept (SRS §6) | FR-040, LQ-07 |
| P14-4 | Question picking shows ID, matter and number of citations, but never research status or agent labels (LQ-02) | FR-025, LQ-02 |

### P15 Exports `/admin/exports` (FR-042, FR-043; D11)

There are two options. **D11 (new decision):**

- **(a) CLI only.** The page explains the operator export, which is already
  tested in T12.
- **(b) Browser export as well.** The admin's browser reads the dataset's
  reviews (one read per review) and produces the same files with
  `contract.exportV1/exportV2/toCsv`. That means several downloads (or one
  zip, which needs a new dependency) and a manifest.

Recommendation: **(a) for the pilot**, revisited in Phase 08. It avoids a
second export path to test and a zip dependency.

Decision (Phase 08 prompt): **(a) CLI only.** The page shows the command
for the chosen dataset, the counts it will export and the files it writes.
P15-1 and P15-2 are met by the CLI (T12). The reviewer's own export
(P09-3) is on `/history`: JSON and CSV of their own submitted reviews on
active assignments, equal to the CLI files for that reviewer.

| AC | Criterion | SRS |
| --- | --- | --- |
| P15-1 | Default export excludes drafts; drafts only when explicitly selected and marked | FR-043 |
| P15-2 | Output equals the tested CLI output for the same data (same contract functions) | FR-042 |

### P16 Datasets `/admin/datasets` (Phase 08)

Lists each imported version with state, guideline version, corpus source,
question and citation counts, artifact hashes and import time, all as
imported. `status: unverified` is shown as stored. Read-only: import and
activation stay operator commands (FR-044, FR-045).

### P17 Audit history `/admin/audit` (Phase 08)

Newest first, 50 per page with "Load more", filtered by action (Show:
all, submissions, assignments, revocations, account changes, admin grants
and revocations). Each row gives the time, the action, the actor and the
target by pseudonym and email where known, and for account changes the
status before and after and the reason. Read-only; the rules make events
append-only.

## 6. Keyboard and accessibility

| Shortcut | Action | Where |
| --- | --- | --- |
| `Tab` / `Shift+Tab` | Move through controls in visual order | All |
| `F6` / `Shift+F6` | Move focus between queue, reading and evidence panes (landmarks) | P06 |
| `Alt+↓` / `Alt+↑` | Next or previous question (flushes save first) | P06 |
| `Ctrl/⌘+S` | Save now | P06 |
| `Esc` | Close dialog or drawer; from a statute source, back to citations | P06, P07, navigation drawer |
| `Enter` / `Space` on the sidebar toggle | Collapse or expand the sidebar | Signed-in shell (§2.1) |
| `?` (not in text fields) | Show shortcuts | P06 |

No single-character shortcuts work while a text field has focus, which
meets WCAG 2.1.4.

Accessibility requirements, all tested in Phase 09:

- **Landmarks and headings:**
  - a skip link "Skip to question", as in legacy
  - one `h1` per view, with a correct heading order
  - panes are labelled `aside` and `main` landmarks
- **Focus management:**
  - after navigating, focus moves to the "Scenario" heading
  - dialogs trap focus and return it to the control that opened them
  - drawers return focus to their toggle
  - focus is always visible
- **Forms:** every control has a visible label. Errors use text plus an
  icon and are linked with `aria-describedby`. The validation message
  region is `role="status"`; blocking errors use `role="alert"` once.
- **Toggles:** label toggles use `aria-pressed` and a group label, "Label
  for [citation]".
- **Live regions:** save status and toasts announce politely and are
  rate-limited.
- **Reflow:** at 320 CSS px there is no horizontal page scroll, except
  inside the statute body if a table needs it. Text resizes to 200%
  without losing content.
- **Target size:** at least 24×24px (WCAG 2.5.8), and 44px on coarse
  pointers.
- **Motion:** reduced-motion users get no animations. There is no
  auto-advancing content.
- **Contrast:** the token pairs in `DESIGN_SYSTEM.md` §9 are measured.
  axe is run on every page and state.

## 7. Responsive behaviour

The workspace breakpoints apply to the content area beside the sidebar
(§2.1). Window widths for each sidebar state:

| Workspace layout | Content width | Window, sidebar expanded (248px) | Window, sidebar collapsed (64px) | Window, below 1024px (drawer) |
| --- | --- | --- | --- | --- |
| Three panes | 1280px and wider | 1528px and wider | 1344px and wider | n/a |
| Queue rail, reading and evidence | 1040–1279px | 1288–1527px | 1104–1343px | n/a |
| Reading pane only; queue and evidence drawers | below 1040px | 1024–1287px | 1024–1103px | below 1024px |

Below 700px the workspace is a single column with a sticky toolbar. The
navigation is a drawer below 1024px on every signed-in page, and admin
tables scroll inside their container.

On a 1280px laptop with the sidebar expanded, the evidence pane is a
drawer; collapsing the sidebar brings it inline. This follows from
measuring the content area; it is listed for the product owner to confirm.

Phase 09 tests and records the supported browsers: current Chrome, Firefox
and Edge on desktop, and the narrow mobile layout (NFR-08).

## 8. Content rules

- **Keep the legacy wording:** field labels, buttons ("Suggest a change",
  "Add missing authority", "Submit review"), the zero-citation sentence,
  source warnings and the six validation messages.
- **Error messages** say what happened and what to do next. They never
  include review text, tokens or stack traces (NFR-13).
- **Dates** use the user's locale with an unambiguous format (e.g. "2 Dec
  2026, 14:32"). Timestamps shown are server times.
- **The UI is English only** (OQ-04). Text is kept in one module so
  translation can be added later.

## 9. Traceability (SRS to pages and acceptance criteria)

| SRS ID | Pages and acceptance criteria |
| --- | --- |
| FR-001 | P01-1, P01-2 |
| FR-002 | P02-1–P02-4, P13-2 |
| FR-003 | ST-A1–A3, P03-1, P03-2, P06-11 |
| FR-004 | P03-2, P13-1–P13-4, P06-11 |
| FR-005 | P01-3, P11-1, §3.4 |
| FR-006 | ST-A4, ST-A5, P02-2, P02-3, P02-5, P04-1 |
| FR-010 | P05-1, P05-3, P05-6 |
| FR-011 | P05-2, P08-3 |
| FR-012, FR-013 | P06-1 |
| FR-014 | P06-2, P10-1–P10-3, P08-4 |
| FR-015 | P06-3, P07-7 |
| FR-016 | P05-4, P05-5, P09-1, P09-2, P06-14 |
| FR-020–FR-024 | P07-1–P07-8 |
| FR-025, FR-037 | P06-12, P08 read-only, P12-5, P14-4 |
| FR-030, FR-031 | P06-4 |
| FR-032 | P06-7, F3 |
| FR-033 | P06-4–P06-6, §3.3 |
| FR-034 | P06-8, P08-1, P08-3, F3 |
| FR-035 | P08-2 |
| FR-036 | P06-9, F4 |
| FR-038 | P06-10, P09-3, §3.4 |
| FR-040 | P14-1–P14-3, F7 |
| FR-041 | P12-1–P12-4 |
| FR-042, FR-043 | P15-1, P15-2, F8 |
| FR-046 | P13-1, P14-2 |
| NFR-03 | P01-2, P03-3, P11 |
| NFR-04, NFR-06 | §3.3, §3.4, P06-5, P06-6 |
| NFR-07 | §6, P05-3, P07-6, P08-1 |
| NFR-08 | §7, P06-3 |
| NFR-11 | P05-7, P06-13, P06-14, P09-1, P12-1, P12-3 |
| NFR-13 | P02-5, ST-D3, §8 |

## 10. Legacy parity checklist

Every behaviour of `qa/application/app.js` and `review.js` is either kept or
replaced deliberately:

| Legacy behaviour | Portal |
| --- | --- |
| Typed reviewer ID, saved in the browser | Replaced by Google sign-in and the admin-assigned pseudonym (FR-002) |
| localStorage drafts | Replaced by central drafts with autosave (FR-033); nothing kept locally (FR-005) |
| Queue with search, progress, Previous and Next | Kept; progress counts the assigned batch (FR-011) |
| Scenario, question, added facts, IRAC, claims | Kept exactly (P06) |
| Suggest a change per IRAC part and per citation | Kept |
| Three citation labels; click again to clear | Kept (toggle group) |
| Missing authorities: add, remove, citation, reason | Kept |
| Statutes-only, Verdict, conditional note box | Kept |
| Validation messages and order | Kept (`contract.validation`) |
| Submit with client time | Replaced by confirmation, server time, atomic and immutable submission |
| Agent notes after submit | Withheld until LQ-06 (D5) |
| Source viewer: highlight rule, warnings, amendments, principal Act, retry, stale-request guard | Kept (P07) |
| Guide dialog and print | Kept (P10, same text) |
| JSON and CSV export with drafts | Replaced by admin and operator export, submitted by default (FR-043); optional own export (P09-3) |
| Mobile drawers at 1040px and 700px | Kept |

## 11. Open decisions affecting the UI

| ID | Topic | Default until decided |
| --- | --- | --- |
| D1 | Static statute files | Firestore section fallback behind the corpus interface |
| D9 | CSV row order | Deterministic order (affects exports only) |
| D10 | Logo reuse | Logo mark in use since the UI enhancement (2026-12-06) at the project lead's direction; owner confirmation outstanding |
| D11 | Browser export (P15) | Decided in Phase 08: CLI only |
| LQ-02 | Assignment by research status | Assign by ID; no status shown |
| LQ-06 | Agent notes after submission | Not shown |
| LQ-08 | Privacy notice wording, retention, region | Placeholder; blocks release |
| OQ-04 | Language and invitations | English; manual invitation, no automatic emails |
