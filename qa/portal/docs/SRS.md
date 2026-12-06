# Draftly Research — Legal QA Review Portal

## Software Requirements Specification (SRS)

| Document control | Value |
| --- | --- |
| Version | 0.1 — proposed baseline |
| Date | 2026-12-04 |
| Status | Draft for research-team approval; not legal-methodology approval |
| Intended repository location | `qa/portal/docs/SRS.md` |
| Product | Draftly Research — statutory QA reviewer portal |
| Scope | Phase 01 requirements; Phase 02 architecture and security proof of concept follow |

**Normative language:** MUST denotes a release requirement; SHOULD denotes a recommended requirement with a documented exception; MAY denotes an optional enhancement. P0 = mandatory for pilot; P1 = desirable after core pilot functionality; P2 = deferred. All P0 requirements require evidence of acceptance before real reviewers receive access. No production resources, accounts, deployment or code changes are authorized by this document alone.

## 1. Purpose and background

Draftly's research team needs an independent, reproducible lawyer-review workflow for proposed statutory question-answer benchmark records. The current local prototype serves a generated static bundle through a Python loopback server. Reviewers enter an assigned ID; drafts and submissions live in browser localStorage. A reviewer can export JSON or CSV, but identity and review isolation are not enforced by a trusted service.

The new portal shall provide a professional web interface, Google authentication, controlled access, centralized persistence, reliable submissions, and research-compatible exports while preserving the existing annotation semantics. It shall not generate new answers, deliver legal advice or independently decide whether a legal claim is correct. The platform records expert assessments; only authorized research personnel can designate validated benchmark data according to an approved research protocol.

### 1.1 Goals

- Provide an accessible, low-friction workspace for real lawyers to read questions, IRAC answers and legal evidence.
- Capture independent, attributable, durable annotations without exposing previous machine assessments prematurely.
- Preserve the frozen corpus, original drafts, existing identifiers and review provenance.
- Enable the research team to approve participants, assign work, monitor progress and export reproducible data.
- Target zero recurring infrastructure cost without a billing account; security and research integrity take precedence over any particular provider.
- Maintain a small modular application with automated tests and a documented deployment/recovery process.

### 1.2 Scope boundaries

**Included:** public landing/sign-in; approved reviewer access; queue and workspace; existing evidence navigation and review controls; drafts and immutable submissions; admin approvals/assignments/progress/export; data import and versioning; privacy/security; testing; free-tier deployment readiness.

**Excluded from MVP:** legal chat/RAG inference; new answer generation; lawyer credential verification automation; payment; public dataset release; automated legal verdicts; case-law harvesting; automated adjudication; real-time collaborative editing; native mobile app; new claim-level scoring or changes to annotation taxonomy without approval. No custom password system, microservices, Kubernetes or paid cloud functions are assumed.

## 2. Evidence and current baseline

The following baseline was inspected from the uploaded `draftly-qa-analysis.tar.gz` and `draftly-qa-dist.tar.gz`. These are snapshots, not a live verification of the latest repository commit.

| Artifact | Observed responsibility |
| --- | --- |
| `qa/application/README.md` | Local build/serve and reviewer-ID workflow |
| `qa/application/build.py` | Builds browser data from research records and frozen corpus; validates 144 distinct questions |
| `qa/application/index.html` | Workspace, guide and dialogs |
| `qa/application/app.js` | Navigation, evidence rendering, local persistence, submission and export |
| `qa/application/review.js` | Labels, verdicts, validation, highlighting, JSON/CSV schema |
| `qa/application/startup.js`, `styles.css` | Startup and visual layout |
| `qa/data/qa/proposed-gold.jsonl` | Original proposed benchmark records, legal maps and research status |
| `qa/data/corpus/{manifest.json,acts.jsonl,sections.jsonl,provisions.jsonl,edges.jsonl}` | Frozen corpus |
| `qa/application/dist/data/questions.json`, `data/acts/*.json` | Generated question and instrument data |
| `qa/references/` | Existing UI reference material |

Build dependencies outside QA: `data/evaluvation/statutory-qa-v1/candidates/matters/`, `data/evaluvation/statutory-qa-v1/annotations/matters/`, and `data/legal-sources/manifests/source-registry.csv`. Preserve the spelling of the existing repository path. The supplied generated bundle makes data inspection possible, but the full repository build and browser workflow must still be verified locally.

### 2.1 Observed data inventory

| Metric | Snapshot value |
| --- | ---: |
| Questions | 144 |
| Distinct matters | 92 |
| Instruments | 112 |
| Statutory sections | 4,557 |
| Question citation entries (not unique corpus provisions) | 1,587 |
| Answer claims | 1,734 |
| Maximum citations on one question | 28 |
| Generated data bytes | 8,466,852 |
| Largest compact question JSON (UTF-8 bytes) | 55,665 |
| Largest measured section JSON (UTF-8 bytes, default spacing) | 51,272 |

Original research status counts: proposed_gold 50; blocked_missing_authority 33; reserved 31; needs_legal_review 27; blocked_temporal_uncertainty 2; blocked_scenario_ambiguity 1. These are existing research labels, **not lawyer verdicts**; do not show them before an independent review. A record flagged proposed_gold is not equivalent to approved gold.

Snapshot provenance: corpus fingerprint `f119236b806f0ff2e3d905c120e3a7319a497e8b7eea085655ef17e34fce9d30`; draft version `46b358e129bd1eb7deea7bcdb10e20f8eeac92385dccdef1f1b11e3c10b2a281`; guideline version `1`. Recompute/verify against the current source when importing; do not silently hardcode these as future versions.

## 3. Stakeholders and authorization model

| Actor | Allowed scope |
| --- | --- |
| Visitor / signed-out | Public landing and authentication; no restricted data |
| Authenticated, unapproved / suspended user | Own access status, sign-out; no review content or other users' data |
| Approved reviewer | Own assignments, associated reviewer-visible data and evidence, own drafts/submissions; no other reviewer's work |
| Research administrator | Manage access/assignments, inspect progress, approved research exports and dataset versions; no impersonation or rewriting of a submitted review |
| Maintainer / trusted operator | Controlled data imports, recovery, deployments and privileged scripts; separate from normal application access |

Google sign-in authenticates identity, not legal qualifications. The research team must approve a lawyer separately. One person may hold an administrative and reviewer role only under a documented conflict-of-interest protocol; independent reviewing remains isolated. Admin privileges must be provisioned by a trusted operator and never self-granted. For MVP, admin actions may be performed by a secure operator CLI if a browser admin action cannot be implemented safely on the no-billing architecture; the progress interface remains required. Do not distribute privileged credentials to client code.

## 4. Functional requirements and acceptance criteria

The following tables give the required behavior and a minimum verification for each item. More detailed test cases belong in the later test plan.

### 4.1 Entry, identity and access

| ID | Priority | Requirement | Acceptance criterion |
| --- | --- | --- | --- |
| FR-001 | P0 | Public landing explains research purpose, invitation/approval, privacy notice and Google sign-in; no legal-advice claims. | Anonymous visit renders public content only; direct private routes/data denied. |
| FR-002 | P0 | Authenticate with Google via managed auth; use immutable provider UID and server-controlled reviewer mapping. | Successful sign-in resolves correct account; cancellation/failure is recoverable; no editable identity field. |
| FR-003 | P0 | Only team-approved active accounts may access review data. New accounts remain pending until approval. | Unapproved and suspended users cannot read restricted documents or write reviews even via direct SDK calls. |
| FR-004 | P0 | Support approval, suspension and role provisioning by authorized administrators/operators. | Reviewer cannot change their role, approval, reviewer ID or assignments; suspension denies subsequent protected requests. |
| FR-005 | P0 | Sign-out and account switching clear user-specific client state and private caches; restore active session safely. | Account B cannot see account A's prior queue, drafts or notes; unauthorized routes redirect appropriately. |
| FR-006 | P0 | Present clear access-denied, session-expired, pending and authentication-error states. | Tested with expired/invalid session and unauthorized route navigation. |

### 4.2 Assignments and reviewer workspace

| ID | Priority | Requirement | Acceptance criterion |
| --- | --- | --- | --- |
| FR-010 | P0 | Display assigned questions, ID/topic search, previous/next navigation, and pending/draft/submitted status. | Search and navigation return only permitted assignments; counts match persisted state. |
| FR-011 | P0 | Show progress for the reviewer's assigned version/batch, not necessarily all 144 questions. | With 10 assigned and 3 submitted, progress is 3/10 after reload. |
| FR-012 | P0 | Show source question, scenario, matter reference date (session fallback), and clearly identified added facts. | Text/IDs agree with generated bundle for representative enriched and non-enriched questions. |
| FR-013 | P0 | Display original IRAC answer (Issue, Rule, Application, Conclusion), claims and claim-linked citations without alteration. | All IRAC text and citation links match source; no editable source fields. |
| FR-014 | P0 | Show versioned annotation guide and existing definitions/practice examples; printable guide SHOULD be available. | Guide matches baseline or approved version; version bound to review. |
| FR-015 | P0 | Responsive reading-first workspace: question queue, main answer, evidence/review panel; accessible navigation. | Desktop and narrow view support all core actions without losing draft content. |
| FR-016 | P1 | Resume last accessible assignment and optionally filter by status. | Returning reviewer can resume; reassigned or unauthorized records cannot be opened. |

### 4.3 Legal evidence

| ID | Priority | Requirement | Acceptance criterion |
| --- | --- | --- | --- |
| FR-020 | P0 | List cited provisions with citation, excerpt and review controls; retain question-specific provision IDs. | Every generated citation is available, including those reached only through claims. |
| FR-021 | P0 | Open frozen instrument/section, original source URL when available, edition/publisher and section selector. | Representative citations resolve to exact section and available source metadata. |
| FR-022 | P0 | Preserve exact pinpoint/unique excerpt highlighting; if uncertain, show a warning rather than inventing a highlight. | Unique match highlighted; repeated or absent text produces appropriate fallback. |
| FR-023 | P0 | Display recorded amendments, linked amending/principal instruments and unavailable-source warnings; preserve temporal caveats for consolidated editions. | Test linked, unavailable, consolidated and unhighlightable fixtures. |
| FR-024 | P0 | Recover from evidence load failures and prevent stale results after changing questions. | Failed request shows retry; delayed previous-question response never replaces current evidence. |
| FR-025 | P0 | Keep original agent labels, rationale, verifier notes and blocker information inaccessible before submission, not just hidden in UI. | Inspect network, static assets and direct database requests; none expose restricted fields before authorized release. |

### 4.4 Annotation capture and submission

| ID | Priority | Requirement | Acceptance criterion |
| --- | --- | --- | --- |
| FR-030 | P0 | Capture existing verdict, statutory sufficiency, overall note, citation labels, suggestions and missing authorities as defined in §5. | All current review fields round-trip without loss. |
| FR-031 | P0 | Provide suggestions per IRAC section and per citation; allow adding/removing missing authority entries with optional citation and reason. | Existing review fields can be entered, edited, cleared and recovered in a draft. |
| FR-032 | P0 | Validate all six baseline rules at submission in UI and at the trusted persistence boundary; enforce enums, types and valid IDs. | Each invalid fixture fails; direct malicious writes fail as well. |
| FR-033 | P0 | Automatically persist drafts centrally with visible saving/saved/error status and bounded, debounced writes. | Refresh or another authorized device restores last acknowledged save; simulated failure is not reported as saved. |
| FR-034 | P0 | Explicitly submit with review confirmation, atomic validation/commit, server timestamp and version binding. | Successful submit appears once, is confirmed by server, and changes progress; network retries do not create duplicate submissions. |
| FR-035 | P0 | Lock submitted reviews against edits/deletes by ordinary reviewers and browser admins. | Direct SDK mutation, delete and status rollback are rejected after submission. |
| FR-036 | P0 | Prevent silent concurrent overwrites (revision check or equivalent) and stale-version submissions. | Two-tab conflict is surfaced; user can recover latest state without silently losing another acknowledged edit. |
| FR-037 | P0 | Preserve the existing post-submission ability to view agent notes, only for the submitted version and only under approved protocol. Until that protocol is confirmed, default deny release. | No premature release; after approved submission, only permitted notes and no other reviewers' annotations are visible. |
| FR-038 | P1 | Provide deliberate save/retry and optional own-review export; handle unsaved navigation/sign-out safely. | Explicit save reports confirmation; unsaved work is warned about; export is scoped to own records. Core unsaved-work warning applies to P0 as well. |

### 4.5 Administration and research export

| ID | Priority | Requirement | Acceptance criterion |
| --- | --- | --- | --- |
| FR-040 | P0 | Manage reviewer approval and assign permitted questions by dataset version; retain assignment history or audit events. | Admin/operator creates assignment; duplicate key rejected; reviewer sees correct queue. |
| FR-041 | P0 | Show progress by reviewer/batch/question and submission state; distinguish drafts from submissions. | Aggregate counts reconcile with fixture data; ordinary reviewers cannot query admin aggregates. |
| FR-042 | P0 | Export submitted reviews in canonical JSON and CSV with provenance and pseudonymous reviewer IDs; retain compatibility with existing v1 format or documented deterministic conversion. | Fixture export round-trips; every submission, citation label, suggestion and missing authority retained; CSV formulas neutralized. |
| FR-043 | P0 | Include drafts only when explicitly requested and authorized; mark them distinctly from submitted reviews. | Default research export excludes drafts; explicit authorized draft export clearly identifies state. |
| FR-044 | P0 | Produce a versioned, repeatable dataset import/verification process from existing Python build artifacts. | Import preserves counts, identifiers, source text and version hashes; rerun does not duplicate records; missing references fail validation. |
| FR-045 | P0 | Support separate dataset versions without overwriting originals, annotations or assignments already in use. | Import version B leaves version A and its reviews reproducible. |
| FR-046 | P0 | Record sensitive administrative actions and submission provenance with actor, event, target and trusted time; protect records against ordinary-client alteration. | Audit entries can be reconciled with fixture actions; client cannot forge or delete protected events. |
| FR-047 | P1 | Provide a documented import of legacy local JSON reviews if the team actually has them; mark imported provenance and unverified historical reviewer identity. | Import dry run identifies conflicts; no silent overwrite or false claim of authenticated legacy identity. |
| FR-048 | P2 | Adjudication, review reopening, agreement metrics UI and validated gold promotion. | Not implemented until research methodology and approval workflow are agreed. |

## 5. Annotation contract (baseline v1)

### 5.1 Existing review fields

| Field | Meaning / allowed values |
| --- | --- |
| `verdict` | `Approve`, `Needs changes`, `Unsure`; empty in incomplete draft |
| `statutesOnly` | `Yes`, `No`, `Unsure`; empty in incomplete draft |
| `note` | Overall suggestion or unresolved issue, free text |
| `labels` | Map from valid question citation ID to `Essential`, `Supporting`, `Not needed` |
| `suggestions` | Map from IRAC key (`issue`, `rule`, `application`, `conclusion`) or valid citation ID to free text |
| `missing` | List of entries `{id, citation, reason}`; citation optional, reason required for submission |
| `updatedAt`, `submittedAt` | Draft update and submission timestamp; trusted server time for new system; null submission until committed |

Guide semantics from `index.html`: Essential — removing provision leaves a required step unsupported or could change conclusion; Supporting — helps explain answer but required steps hold without it; Not needed — context only or irrelevant. Approve when answer and essential authorities are sound; Needs changes for an identifiable correction; Unsure for unresolved question. Check applicability on relevant date and whether added facts change the answer. Preserve guide language; legal team decides revisions.

### 5.2 Submission validation (exact logical baseline from `review.js`)

| ID | Condition for valid submission | Negative acceptance fixture |
| --- | --- | --- |
| VAL-01 | Verdict and statutes-only answer are present. New boundary additionally enforces allowed enum values. | Empty or unsupported value |
| VAL-02 | Needs changes requires a non-whitespace overall note OR at least one non-whitespace suggestion. | Needs changes with whitespace-only note/suggestions |
| VAL-03 | Unsure requires a non-whitespace overall note. A citation suggestion alone does not satisfy it. | Unsure with only a suggestion |
| VAL-04 | Every citation must have a label OR, if verdict is not Approve, its own non-whitespace suggestion. Approve requires every citation labelled. | Missing citation label without same-citation note; approval with note but no label |
| VAL-05 | Every missing authority entry has a non-whitespace reason. Citation may be blank. | Empty reason in any entry |
| VAL-06 | Approve cannot have any missing authority entries. | Approve with one complete missing authority |

Do not invent additional substantive legal conditions, e.g. requiring `statutesOnly=Yes` for every approval. The existing validator does not impose that relationship. Ask the research team whether it should change (LQ-03). Enforce structural safeguards (valid citation/IRAC IDs, unique missing entry IDs, type checks, server timestamps, size limits) separately. Document any approved divergence between UI and trusted validation; run equivalent fixture cases on both. Include zero-citation cases and up to the observed 28 citations, plus oversized/adversarial payloads. Drafts may be incomplete; structural/security checks still apply.

## 6. Logical data and state requirements

This section defines required information, **not a finalized Firestore schema**. Phase 02 determines physical collections, bounded representations, indexes and transactions.

| Entity | Minimum logical attributes and constraints |
| --- | --- |
| Account | UID, pseudonymous reviewer ID, approval status, authorized role, minimal contact info, trusted timestamps; immutable identity mapping |
| Dataset version | Stable ID, corpus fingerprint, draft hash, guideline version, import time, source commit if known; immutable version after activation |
| Question | Dataset version + question ID, matter ID, date/session, scenario/question, added facts, IRAC, claims, citation references; original data read-only |
| Evidence | Versioned instrument/section IDs, excerpt/pinpoint, edition, publisher, URL, events and links; preserve exact text |
| Restricted agent notes | Dataset/question/citation keys, blocker, machine labels, rationale and verifier notes; separate access boundary |
| Assignment | Dataset/question/reviewer identity, status or computed state, assignment metadata; unique logical key; controlled changes |
| Review | Assignment identity, baseline payload, state, revision, provenance and server timestamps; one active logical review per assignment |
| Audit event | Actor, action, target, trusted time and relevant revision; append-only for normal application workflows |

State machine: `assigned → draft → submitted`. Assigned may submit directly if valid; draft may update until successful submission. Submitted is terminal for MVP. Suspension stops protected access without deleting research. Reassignment/revocation must not delete existing drafts/submissions; define how retained drafts are handled before pilot. Review edits require current assignment, active account and matching revision/version. No ordinary client can edit frozen data, alter review ownership or manufacture a submitted timestamp.

Data integrity: unique IDs scoped to version; every claim citation must resolve; every citation section/instrument must resolve or carry explicit source-unavailable status; preserve provenance and original source links; validate counts and hashes before import; do not merge versions implicitly. Separate reviewer-visible and machine assessment data; avoid putting raw source dataset with restricted fields into public build assets. Since some source data may already be public in the Git repository, portal-level blinding is not a guarantee against outside discovery. Research team must address external access and disclosure in its protocol (LQ-09).

### 6.1 Export compatibility

Current JSON envelope: `schemaVersion: 1`, `reviewerId`, `corpusFingerprint`, `draftVersion`, `guidelineVersion`, `reviews[]` containing `questionId`, `matterId` and the review fields in §5. Preserve a legacy-compatible export per reviewer/version or a documented conversion. A canonical multi-reviewer export MAY use a new schema version with explicit migration and stable IDs; do not falsely label it v1. JSON is the lossless research format. Existing CSV header:

```text
reviewer_id,question_id,matter_id,corpus_fingerprint,draft_version,guideline_version,submitted_at,type,record_id,decision,statutes_only,citation,note
```

Row types: `question`, `provision`, `suggestion`, `missing_authority`. Maintain escaping, Unicode and formula-injection protection from `toCsv`; retain exact text in canonical JSON. Explicitly record draft vs submitted state, export timestamp, filters, schema version and counts in a new export manifest when necessary. Avoid emails/names in routine research exports. Agreement-analysis input should retain independent reviews per question, not average or collapse them automatically.

## 7. Non-functional requirements

Targets below are proposed engineering acceptance targets, not measured current performance or guaranteed provider SLA. Confirm pilot workload and privacy requirements with the team.

| ID | Priority | Requirement and measurable acceptance |
| --- | --- | --- |
| NFR-01 | P0 | Zero recurring infrastructure spend: no linked billing account or required paid service; verify actual project plan and hosting/auth/database availability before pilot. Any change needs explicit approval. |
| NFR-02 | P0 | Security: deny by default, UID/role/assignment scoped authorization, server-side or trusted database-boundary checks, no secrets in browser or Git; automated allow/deny tests pass. |
| NFR-03 | P0 | Privacy: minimize PII, restricted exports, clear participation notice; document retention, data location and authorized recipients before real data is collected. |
| NFR-04 | P0 | Integrity: no unacknowledged data loss presented as saved; successful submission atomic and idempotent; all source versions preserved. |
| NFR-05 | P0 | Performance target: on a documented ordinary laptop and simulated 10 Mbps/100 ms RTT, p95 initial usable protected queue within 4 s after auth and p95 question/evidence navigation within 2 s for 20 representative accesses; exclude OAuth consent time and record cold/warm state. Tune targets after pilot measurements. |
| NFR-06 | P0 | Autosave: debounce approximately 1–2 s after inactivity, with acknowledged status and retry; flush before submission, avoid write-per-keystroke and save on important transitions. No guarantee of offline persistence. |
| NFR-07 | P0 | Accessibility target: WCAG 2.2 AA for core flows; keyboard access, focus management, labels, contrast, errors not color-only; automated checks plus manual keyboard review. Do not claim certification. |
| NFR-08 | P0 | Compatibility: current supported Chrome, Firefox and Edge on desktop; narrow mobile layout usable for reading/review. Record versions tested. |
| NFR-09 | P0 | Maintainability: feature-oriented modules, typed contracts, reusable components, lint/typecheck/test/build in CI, documented local setup; no duplicate authoritative rules without parity tests. |
| NFR-10 | P0 | Recovery: team-controlled encrypted export/backup of research data, proposed daily during active review and before migrations; test restore in isolated environment; target RPO 24 h and RTO one working day subject to team approval. |
| NFR-11 | P0 | Quota awareness: estimate/read measured storage, reads/writes and hosting transfer; monitor quota during pilot and document exhaustion/recovery behavior. |
| NFR-12 | P0 | Transport and web security: HTTPS, safe rendering of untrusted content, restricted external links, appropriate CSP/security headers and secure auth configuration; test XSS, cross-user access and privilege escalation. |
| NFR-13 | P0 | Observability: actionable errors without sensitive text/tokens, quota monitoring and documented issue triage. Avoid external telemetry unless approved. |
| NFR-14 | P1 | Reproducible research exports with deterministic sorting and documented transformations; confirm count and content checksums for reproducibility. |

## 8. Infrastructure constraints and Phase 02 feasibility gate

Preferred candidate (not final ADR): React + TypeScript + Vite; React Router; Tailwind/shadcn UI where justified; Firebase Authentication (Google), Cloud Firestore Standard, Firebase Hosting on Spark; Firebase Emulator Suite; Vitest and Playwright; existing Python build plus controlled import/export; GitHub Actions. TanStack Query and form libraries are optional, only if they solve actual needs. No paid Cloud Functions, Cloud Storage dependency or App Hosting assumed. A public hosting shell does not grant access to protected data.

Official provider documentation checked 2026-12-04 (see links below). As a planning baseline, reverify Firestore's free quota (1 GiB stored, 50,000 document reads/day, 20,000 writes/day and 20,000 deletes/day for Standard free quota, plus network limits), Firebase Hosting Spark (10 GB storage and 10 GB/month transfer as listed on the pricing page), and auth quotas against official pricing before selecting. Supabase Free lists a 500 MB database and pausing after one week of inactivity. Firebase App Hosting is not the same as classic Firebase Hosting and requires Blaze; do not select it for this design. Provisional usage scenario: 10 reviewers × 15 questions/day × 15 reads = 2,250 reads/day; × 20 writes = 3,000 writes/day; excludes dashboards, indexes, rule-dependent reads, retries and import/backup. Actual usage must be measured; this is not a guarantee. Use paged queues, bounded evidence requests, debounced saves and selective indexes. Do not enable billing to resolve quota exhaustion without approval.

**Critical blocker to resolve before full implementation:** Firestore Rules cannot perform arbitrary loops or generically validate every nested map/list element. Cross-document rule calls and evaluation complexity are limited. A single client-side validated review document is not sufficient. Phase 02 must prototype a bounded, enforceable review representation or an independently trusted no-cost validation mechanism. Do not weaken VAL-01–06, immutable submissions, identity enforcement or blinding to fit Firebase. A trusted script using Admin SDK is privileged and bypasses Firestore rules; it is not a safe client API.

Gate evidence required:

1. Rules enforce signed-in approved reviewer access, assignment ownership, immutable roles, and deny cross-user reads/list/writes, including direct SDK attacks.
2. All six submission rules, allowed enum/ID checks and immutable submitted state pass emulator tests, including 28 citations, zero citations, whitespace cases and invalid arbitrary nested entries. Demonstrate rule evaluation stays within limits and no partial submission occurs.
3. Agent notes physically separated and denied before authorized release, including deployed asset inspection. Acknowledge public-repository limitation.
4. Show version binding, conflict handling, idempotent submission, import/export fidelity and backup/restore on representative data.
5. Demonstrate expected quota usage and no-billing plan suitability; record operational dependencies and costs. Test auth configuration using a controlled test environment before pilot.
6. Record an architecture decision comparing Firebase with Supabase/PostgreSQL (including free-tier inactivity risk) and, if useful, Neon with a trusted API/auth path. If Firestore cannot enforce the contract simply and safely on Spark, choose a suitable alternative and explicitly document availability/cost tradeoffs. Do not proceed until team approves ADR.

Official references for Phase 02 (recheck at decision time):

- <https://firebase.google.com/pricing/>
- <https://firebase.google.com/docs/firestore/quotas>
- <https://firebase.google.com/docs/firestore/security/rules-fields>
- <https://firebase.google.com/docs/firestore/security/rules-conditions>
- <https://firebase.google.com/docs/hosting/serverless-overview>
- <https://firebase.google.com/docs/app-hosting/costs>
- <https://supabase.com/docs/guides/platform/free-project-pausing>
- <https://supabase.com/pricing>
- <https://neon.com/pricing>

## 9. Legal, research and operational decisions pending

No coding agent shall resolve these by inventing rules. Existing semantics remain the provisional baseline; block affected production features until resolved. Other engineering work may proceed after architecture approval.

| ID | Decision needed | Owner / provisional handling |
| --- | --- | --- |
| LQ-01 | Are verdicts, labels, guide and validation rules final? | Himath + legal/research lead; preserve v1 |
| LQ-02 | Which questions/status classes should be assigned? Is each reviewed by one or multiple lawyers? | Research lead; explicit assignments, no automatic gold filtering |
| LQ-03 | Should Approve be allowed with `statutesOnly=No/Unsure`? | Legal/research lead; preserve baseline without extra restriction |
| LQ-04 | Should claims get independent scores, or retain linked evidence and IRAC suggestions only? | Research lead; defer new taxonomy |
| LQ-05 | Who handles missing case authority, historical applicability, scenario ambiguity or corrections? | Lawyers/research lead; capture existing fields, no auto-resolution |
| LQ-06 | When can agent notes be disclosed, and could disclosure bias later reviews? | Research methodology owner; default deny before explicit approval |
| LQ-07 | Can submitted work be reopened or superseded? How are disagreements resolved and gold status promoted? | Research lead; submitted immutable, adjudication deferred |
| LQ-08 | Consent/notice, retention, access to identities, hosting region, data sensitivity, institutional/ethics and applicable privacy obligations? | Research lead/institution; no real participant onboarding before resolution |
| LQ-09 | Is public exposure of machine labels/answers through Git acceptable for independent review? | Research lead; document limitation, no claim of full blinding |
| LQ-10 | Are historical local exports available and authorized for migration? | Research lead; migration optional and provenance marked |
| OQ-01 | Expected reviewer count, pilot duration, assignment policy and completion target? | Team; use provisional 10/day load scenario |
| OQ-02 | Who owns cloud project, OAuth consent branding, backups, admin provisioning and incident response? | Team; assign accountable operator before deployment |
| OQ-03 | What is acceptable downtime and fallback if free quota exhausted or provider terms change? | Team; propose documented recovery and manual export |
| OQ-04 | Approved domain, accessibility/usability expectations, email invitations and language requirements? | Team; English UI, provider subdomain, manual invitation initially |

## 10. Verification and release acceptance

| Test area | Required evidence |
| --- | --- |
| Data migration | Source manifest, counts, ID/reference checks, version hashes, representative Unicode/IRAC round-trip and idempotent import |
| Domain logic | Unit fixtures for six rules, enums/IDs, whitespace, zero/max citations, missing-authority and export escaping |
| Authorization | Emulator/direct API tests for anonymous, pending, active A/B, suspended, admin, forged role/identity/assignment, hidden notes, invalid submission and submitted mutation |
| Reliability | Failed save, retry, reload, cross-device recovery, stale revision, simultaneous submit, version change, navigation during save |
| User flows | Playwright: login test fixture, queue, source/amendment view, all verdict paths, save, submit, read-only state, admin assign and export; real Google sign-in smoke test separately |
| UI quality | Keyboard/focus, responsive layouts, readable long legal text, error messages, manual lawyer usability walkthrough |
| Security/release | Dependency review, no secrets/private exports in Git/build, HTTPS/headers, quota review, rule deployment test, no public restricted data |
| Operations | Backup and isolated restore demonstration; rollback runbook; named project owner; no unintended billable resource |

Pilot entry: all P0 criteria passed with evidence; approved ADR; legal/protocol decisions affecting the pilot resolved; authorized reviewer accounts; test data segregated; backup/recovery and deployment runbooks available. No known critical/high security or data-integrity defects. Pilot exit: gather lawyer feedback, verify actual exports and workflow against approved methodology, resolve blocking defects and obtain research-team approval before wider use. Approval of this SRS alone does not authorize production release.

## 11. Delivery and change control

- Phase 00: inspect legacy source and generated dataset (static analysis complete; local full-build/browser parity still to verify).
- Phase 01: review this SRS, classify scope and open decisions, obtain baseline approval.
- Phase 02: isolated architecture/security proof of concept; ADR, logical/physical data model, threat model, test evidence and cost estimate.
- Phase 03: UI/UX specification and wireframes reviewed with at least a representative reviewer if available.
- Phase 04: initialize modular portal alongside legacy prototype in a feature branch; local environment and CI.
- Phase 05: identity, approval, authorization and protected data import.
- Phase 06: review workspace, evidence, draft persistence, validation and submission.
- Phase 07: administration, progress, exports, backups.
- Phase 08: security, end-to-end, accessibility and performance testing.
- Phase 09: approved staging/production deployment, runbooks, CI/CD and rollback.
- Phase 10: controlled lawyer pilot and refinements.

Suggested new location `qa/portal/`; keep `qa/application/`, frozen corpus and original research datasets unchanged. Use small commits; do not push, merge or deploy without explicit team/user approval. Keep ADR, data design, UI spec, threat model, test plan and legal decision log alongside this SRS. Map each implementation task and test to requirement IDs. Any change to legal semantics requires a versioned guide/contract and explicit methodology approval; any change to scope/architecture must be recorded with rationale, owner and acceptance impact.

### Approval checklist

- [ ] Research lead agrees scope and annotation baseline.
- [ ] Engineering lead agrees mandatory P0 requirements and feasibility gate.
- [ ] Research/legal team records open decisions and pilot blockers.
- [ ] Team agrees provisional cost, performance and backup targets (or revises them).
- [ ] Phase 02 authorized; no production deployment authorized yet.
