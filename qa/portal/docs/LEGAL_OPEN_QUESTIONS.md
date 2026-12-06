# Legal QA review portal: open legal, research and operational decisions

| Field | Value |
| --- | --- |
| Status | Mostly open. D1–D4 and the architecture have decisions from the Phase 02 reviews (§4); D9 and D10 await their owners; the LQ and OQ items are open. |
| Date | 2026-12-04 |
| Rule | No engineer or coding agent resolves these by inventing rules. Baseline v1 semantics stay in force until a decision is recorded here with its owner and date. |

## 1. Decisions carried from the SRS (§9)

| ID | Decision needed | Owner | Provisional handling | Blocks |
| --- | --- | --- | --- | --- |
| LQ-01 | Are verdicts, labels, guide text and validation rules final? | Himath with the legal and research lead | Keep v1 exactly | Phase 07 freeze |
| LQ-02 | Which questions and status classes are assigned? One or several lawyers per question? | Research lead | Explicit assignments only; no automatic filtering by research status | Phase 08 |
| LQ-03 | May `Approve` be combined with `statutesOnly = No` or `Unsure`? | Legal and research lead | Allowed, as in legacy | — |
| LQ-04 | Independent claim-level scores, or keep linked evidence and IRAC suggestions only? | Research lead | No new taxonomy | — |
| LQ-05 | Who handles missing case authority, historical applicability, scenario ambiguity or corrections? | Lawyers and research lead | Capture existing fields; no automatic resolution | Pilot |
| LQ-06 | When may agent notes be shown, and could showing them bias later reviews? | Research methodology owner | Denied for every role | Release of FR-037 |
| LQ-07 | Can submitted work be reopened or superseded? How are disagreements resolved and gold status promoted? What happens to retained drafts after reassignment? | Research lead | Submitted is final; adjudication deferred; revoked drafts kept, read-only | Phase 08 |
| LQ-08 | Consent and notice, retention, who may see identities, hosting region, data sensitivity, ethics and privacy obligations | Research lead and institution | No real participant signs in before this is resolved | Phase 10 |
| LQ-09 | Is the public exposure of machine labels through Git acceptable for independent review? | Research lead | See §3; never claim full blinding | Pilot protocol |
| LQ-10 | Do historical local exports exist, and is migrating them authorized? | Research lead | No migration; FR-047 stays optional | — |
| LQ-11 | Claims cite 914 background-fact labels (`BG-1`, `BG-kapila-intestate-1` and similar) that no record defines (Phase 06 finding). Is showing them as plain labels acceptable, or should the research team define them? | Research lead | Open. Decided 2026-12-06: keep the original labels, show them as plain labels marked "background fact label, no separate record", and create no records for them. The research team decides later whether they become structured records. Built this way in Phase 07. | Research team |
| OQ-01 | Reviewer count, pilot length, assignment policy, completion target | Team | 10 reviewers, 15 questions per day (estimate) | Quota sign-off |
| OQ-02 | Who owns the cloud project, OAuth consent branding, backups, admin provisioning and incident response? Which Google account owns the project: personal, RAD or university? | Team | No project created | Phase 10 |
| OQ-03 | Acceptable downtime; fallback if quota runs out or provider terms change | Team | Manual export and a documented recovery procedure | Phase 10 |
| OQ-04 | Domain, accessibility expectations, invitations, languages | Team | English UI, provider subdomain, manual invitation | Phase 03 |

## 2. Decisions raised in Phase 02

| ID | Decision needed | Why it matters | Proposal | Owner |
| --- | --- | --- | --- | --- |
| D1 | Serve statute text as public static files? | Avoids Firestore reads for every source view; the corpus is enacted law and already public in `qa/data/corpus/` | **Conditional:** only after publication rights for the corpus editions and privacy requirements are confirmed. Until then, use the Firestore fallback. | Research lead |
| D2 | Size limits on review text | Legacy has none; rules need a bound to cap cost and abuse | **Approved (technical limits):** note 10,000; suggestions 60,000 joined; 20 missing entries; reasons and citations 40,000 joined; UTF-16 units. Justification and boundary tests are in `DATABASE_DESIGN.md` §4. | Research lead, Himath (review) |
| D3 | Autosave cadence | NFR-06 asks for a 1–2 s debounce; heavy editing could approach the 20,000 writes/day quota | **Approved:** 2 s debounce, at most one automatic save every 15 s, immediate save on blur, navigation and submit, plus an explicit Save button, retry handling, an unsaved-changes indicator and navigation protection | Praveen (Phase 02 review); Himath to review |
| D4 | Blank suggestions in the v1 JSON export | Legacy keeps an emptied box in JSON (the CSV drops it) | **Decided: keep legacy semantics.** Blank suggestions are stored verbatim in `blankSuggestions` and merged back into JSON exports; the CSV omits them as before. | Praveen (Phase 02 review); any change needs research approval |
| D5 | Removing the post-submission "Research agent notes" panel at pilot start | It is visible in the prototype today | Remove until LQ-06 is decided | Research methodology owner |
| D6 | Firestore region and owning account | The region cannot be changed after creation | Decide together with OQ-02 and LQ-08 before creating any project | Team |
| D7 | Supabase fallback acceptance | Its free projects pause after 7 days of low activity and have no backups | Accept only if the Firebase POC fails; name a keep-alive owner | Research lead |
| D8 | Admin actions in the browser or through the operator CLI | Browser admin writes need audited batches in rules | Browser: POC-A showed audited approval, assignment and revocation batches enforced by rules (T1). The admin claim stays CLI-only. | Engineering lead |
| D9 | Order of label and suggestion rows in CSV exports | Legacy follows the reviewer's click order; Firestore maps do not keep insertion order | **Recommended by the Phase 02 review; implemented in POC-B, pending research lead confirmation.** Deterministic order: question citation order, then IRAC. Content is unchanged; only row order differs, and identical reviews give identical exports. | Research lead |
| D10 | Reuse of draftly-platform brand marks and fonts | Fonts are OFL 1.1 with licence files; the logo PNGs have no licence note | **Pending owner approval.** Reuse of authorized assets approved; logo marks only after a Draftly owner confirms. `landing-page/` and assets of uncertain licence are excluded. | Draftly platform owner |
| D11 | Browser export page for admins (P15) in addition to the operator CLI | A second export path adds testing and possibly a zip dependency; the CLI is already tested (T12) | **Decided 2026-12-06: CLI only.** The admin Exports page explains the command; reviewers can download their own submitted reviews (P09-3). | Engineering lead, research lead |
| D12 | Backup key custodian and sealed second copy | Without the key all backups are unreadable; a leaked key exposes and allows forging of backups (R13) | **Blocks production data.** The research lead nominates the custodian before Phase 10 | Research lead |

## 3. Research limitation: public agent annotations (LQ-09)

Proposed wording for the research protocol and any write-up:

> The lawyer-review portal does not show the research agents' assessments
> (provision roles, relevance rationale, verifier notes, blocker text and
> research status) before a reviewer submits. The same assessments are
> stored in the project's public GitHub repository
> (`qa/data/qa/proposed-gold.jsonl` and
> `data/evaluvation/statutory-qa-v1/annotations/matters/*/legal-map.json`).
> A reviewer who searches the repository can therefore see them, so the
> review is blinded within the portal but not blind in an absolute sense.

Options for the research lead (not decided):

1. Accept and disclose the limitation. Ask reviewers to confirm they have
   not consulted the repository.
2. Remove the files from future commits. This does not affect history,
   clones or forks, so the limitation is reduced, not removed.
3. Make the repository private. This affects the published paper and
   anyone who relies on the public repository, and copies made before the
   change remain.
4. Rotate to a fresh dataset version whose agent assessments are never
   published. This needs a new research pass.

Each option changes what the research can claim about independence, so a
methodology owner must choose.

## 4. Decision record

| Date | ID | Decision | Decided by |
| --- | --- | --- | --- |
| 2026-12-04 | D1 | Static statute files only after publication rights and privacy are confirmed | Praveen (Phase 02 review); research lead to confirm rights |
| 2026-12-04 | D2 | Technical size limits approved; justification documented and boundaries tested | Praveen (Phase 02 review); Himath review pending |
| 2026-12-04 | D3 | 2 s debounce, 15 s minimum interval, explicit save, retry, unsaved-change protection | Praveen (Phase 02 review); Himath review pending |
| 2026-12-04 | D4 | Keep legacy JSON and CSV export semantics | Praveen (Phase 02 review) |
| 2026-12-04 | ADR-001 | Firebase Spark conditionally approved, Supabase as fallback; production implementation not approved | Praveen (Phase 02 review) |
| 2026-12-04 | ADR-001–010 | Conditionally approved after POC-A; Firebase Spark selected; Supabase kept as a documented fallback only; POC-B approved; production deployment not approved | Praveen (POC-A review) |
| 2026-12-04 | D9 | Deterministic CSV ordering recommended and implemented; research lead to confirm | Praveen (POC-A review); research lead pending |
| 2026-12-04 | D10 | Logo reuse pending Draftly owner approval; scraped `landing-page/` assets excluded | Praveen (POC-A review); owner pending |
| 2026-12-06 | ADR-006 option B | Phase 07 approved, including option B (claim plus operator-set `adminRole`) for immediate admin revocation | Praveen (Phase 07 review) |
| 2026-12-06 | D11 | Research exports stay the operator CLI; no browser export for admins | Praveen (Phase 08 prompt) |
| 2026-12-06 | D10 | Logo mark used in the portal UI (sidebar, wordmark, sign-in) as re-centred web copies; the Draftly owner's confirmation is still needed before release | Praveen (UI enhancement); owner pending |
