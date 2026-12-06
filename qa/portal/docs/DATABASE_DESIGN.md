# Legal QA review portal: database design

| Field | Value |
| --- | --- |
| Status | Conditionally approved with ADR-001 to ADR-010 (2026-12-04). Verified by POC-A (rules) and POC-B (export, backup and restore round trips) in the emulator. |
| Date | 2026-12-04 |
| Platform | Cloud Firestore Standard on Firebase Spark (`ARCHITECTURE.md` ADR-001) |

## 1. Principles

- Frozen research data is imported read-only and versioned. Imports never
  merge versions (FR-044, FR-045, SRS §6).
- Every key that refers to a citation is scoped by dataset version and
  question. Citation IDs such as `PROV-M001-001` are matter-scoped and
  repeat across questions in the same matter: 1,587 entries contain only
  1,328 distinct IDs.
- Reviewer-visible data and agent assessments live in separate collections
  (FR-025).
- A review document is shaped so that Security Rules can validate it
  without loops (`ARCHITECTURE.md` ADR-003).
- Trusted time comes from `request.time`, never from the client (FR-034).

## 2. Collections

| Path | Written by | Read by | Purpose |
| --- | --- | --- | --- |
| `users/{uid}` | Owner creates as pending; admin or operator changes status | Owner, admin | Account, approval status, pseudonym |
| `datasets/{v}` | Operator import | Active users | Version metadata |
| `datasets/{v}/questions/{qid}` | Operator import | Active assignee, admin | Reviewer-visible question |
| `datasets/{v}/agentNotes/{qid}` | Operator import | Nobody (client) in MVP | Agent assessments |
| `datasets/{v}/instruments/{actId}` | Operator import | Active users (get only) | Instrument metadata and table of contents (ADR-005 fallback, Phase 06) |
| `datasets/{v}/instruments/{actId}/sections/{local}` | Operator import | Active users (get only) | One statutory section; `{local}` is the part of the section ID after `/` |
| `assignments/{aid}` | Admin (audited batch) or operator | Assignee, admin | Who reviews what |
| `reviews/{aid}` | Assignee | Assignee, admin | One review per assignment |
| `audit/{eventId}` | Created inside the batch it records | Admin | Append-only events |
| `reviewerIds/{reviewerId}` | Admin, in the approval batch (Phase 08) | Admin | Registry that keeps each pseudonym unique |

`{v}` is the dataset version ID. `{aid}` is
`{v}__{questionId}__{uid}`, which is deterministic, so a duplicate
assignment is a write to an existing key, and rules reject that (FR-040).
Audit event IDs are deterministic as well:

- `submit__{aid}` for a submission
- `assign__{aid}` for a new assignment
- `revoke__{aid}` for a revoked assignment
- `user__{uid}__{statusRevision}` for an account change

So each action can be recorded only once.

## 3. Documents

### 3.1 `users/{uid}`

| Field | Type | Notes |
| --- | --- | --- |
| `email` | string | Must equal `request.auth.token.email` on create. Used only for approval; never exported routinely (NFR-03, §6.1). |
| `displayName` | string, optional | From the Google profile; bounded length |
| `status` | `pending` / `active` / `suspended` | Create must be `pending` |
| `statusRevision` | int | `0` on create; an admin change sets previous + 1 and writes audit event `user__{uid}__{statusRevision}` in the same batch |
| `reviewerId` | string, optional | Pseudonym such as `R07`, set by admin; immutable once set. Since Phase 08 a new one must be claimed in `reviewerIds/{reviewerId}` in the same batch (§3.8), so two accounts cannot share it. |
| `createdAt` | timestamp | `== request.time` |
| `lastQuestion` | map, optional | `{datasetVersion, questionId}`; the only field the owner may update (FR-016) |
| `relinkedTo` | string, optional | Phase 09: set only by the operator `relink` (Admin SDK) on an old account whose pseudonym moved to the account named here. The rules then refuse any admin change to the document, so it can never be reactivated beside its successor. |
| `adminRole` | bool, optional | Set and cleared only by the operator script (Admin SDK). No client may create, change or remove it, admins included: it is outside `adminUpdateOk`'s allowed keys and the owner's `lastQuestion`-only update. |

Admin status changes (Phase 08) are limited by the rules: an admin cannot
change their own document or the document of an account that holds
`adminRole`; the status must actually change and can only become `active`
or `suspended`; `active` needs a `reviewerId`.

Admin rights need both the `admin: true` custom claim and `adminRole == true`
on an `active` document (ADR-006, option B adopted in Phase 07). Either one
alone grants nothing, and clearing the field ends admin access on the next
request.

### 3.2 `datasets/{v}`

The dataset version ID is
`sqa1-{draftVersion[0:12]}-{fingerprint[0:12]}-g{guidelineVersion}`. For
the current data that is `sqa1-46b358e129bd-f119236b806f-g1`. The format is
provisional.

| Field | Notes |
| --- | --- |
| `corpusFingerprint`, `draftVersion`, `guidelineVersion` | Copied from `build.py` output and recomputed by the import script |
| `sourceCommit` | Git commit of the repository at import time, if clean |
| `counts` | questions, matters, instruments, sections, citation entries, claims |
| `importedAt` | Server time |
| `state` | `staged` / `active` / `retired`; activation is one-way |
| `corpusPath` | Static path for evidence files (D1) |

As built in Phase 06, the document also holds `format`, `formatVersion`,
`status: "unverified"`, `contentHash` (SHA-256 over every document's path
and canonical hash), `documentCount`, `corpusSource: "firestore"`,
`stagedAt` and `activatedAt`. `sourceCommit` is the last commit touching
any input, or null when an input has uncommitted changes. `corpusPath` is
not set while D1 is open.

### 3.3 `datasets/{v}/questions/{qid}`

This document has the same shape as one element of the legacy
`questions.json` `questions[]`, without `agentBlocker` and without the
citation fields `agentLabel`, `reason` and `verifier`. Fields: `id`,
`matter`, `date`, `session`, `question`, `background`, `facts[]`,
`answer{issue, rule, application, conclusion}`, `claims[]`, `citations[]`
(`id`, `sectionId`, `actId`, `citation`, `excerpt`, `pinpoint`,
`subsection`), plus `citationIds` (ordered list) and `order` (the legacy
position, 0 to 143). The largest legacy question is 55,665 bytes, within
the 1 MiB limit.

### 3.4 `datasets/{v}/agentNotes/{qid}`

| Field | Notes |
| --- | --- |
| `blocker` | Legacy `agentBlocker` (95 of 144 questions have one) |
| `researchStatus`, `verifiedPass` | From `proposed-gold.jsonl` |
| `citations` | Map from citation ID to `{label, reason, verifier}` |

Client access is denied (FR-025). Release after submission is deferred to
LQ-06 (FR-037). As built, the document also holds `questionId`.

### 3.4A Corpus documents (Phase 06, ADR-005 fallback)

- `instruments/{actId}`: `id`, `title`, `label`, `edition`, `publisher`,
  `amends`, `source` (http or https URL, or null) and `contents`, an ordered
  list of `{id, number, heading}`.
- `instruments/{actId}/sections/{local}`: the legacy section unchanged:
  `id`, `number`, `heading`, `citation`, `body`, `events` and `linked`.

Instrument plus sections rebuild each legacy `acts/{actId}.json` byte for
byte (T17).

### 3.5 `assignments/{aid}`

| Field | Notes |
| --- | --- |
| `uid`, `datasetVersion`, `questionId` | Must match `{aid}` |
| `citationIds` | Copy of the question's `citationIds`. Rules check equality with the question document on create, then rules use it for VAL-04 (one lookup instead of two). |
| `active` | `false` revokes access without deleting the review (SRS §6) |
| `assignedBy`, `assignedAt` | Admin UID, server time |
| `matter`, `order` | Optional (Phase 09). Copy of the question's matter and dataset position, checked against the question on create. They let the reviewer self-export place a submitted review after the assignment is revoked, when the question itself can no longer be read. Older assignments lack them. |

### 3.6 `reviews/{aid}`

| Field | Type | Rule-level constraint |
| --- | --- | --- |
| `uid`, `datasetVersion`, `questionId` | string | Equal to the assignment; immutable |
| `guidelineVersion` | string | Equal to the assignment's, which equals the dataset's; immutable |
| `state` | `draft` / `submitted` | `submitted` is terminal |
| `revision` | int | `1` on create; previous + 1 on every update |
| `verdict` | `''` / `Approve` / `Needs changes` / `Unsure` | Enum; empty allowed in draft |
| `statutesOnly` | `''` / `Yes` / `No` / `Unsure` | Enum; empty allowed in draft |
| `note` | string | Length bound (D2) |
| `labels` | map citation ID to label | Keys within `citationIds`; values within the label enum |
| `suggestions` | map key to string | Keys within `citationIds` plus the IRAC keys; values never blank |
| `blankSuggestions` | map key to string | Same keys allowed; values empty or whitespace-only, kept verbatim (D4); no key may also appear in `suggestions` |
| `missingOrder` | list of IDs | No duplicates; equal to the keys of the two maps below |
| `missingReasons` | map ID to string | Blank allowed in draft, not on submit |
| `missingCitations` | map ID to string | Optional text |
| `createdAt`, `updatedAt` | timestamp | `== request.time` when written |
| `submittedAt` | timestamp or null | Null until submit; `== request.time` on submit |

Representation changes from legacy v1, all reversible on export:

- Legacy keeps an emptied or whitespace-only suggestion inside
  `suggestions`. Here it moves to `blankSuggestions` verbatim, and the
  export merges the two maps back (D4). Blankness is decided by JavaScript
  `trim()`, as in legacy.
- Legacy `missing[]` is a list of `{id, citation, reason}`. It is
  rebuilt from `missingOrder` and the two maps, in order.
- Legacy timestamps are ISO strings from the client. Here they are server
  timestamps, exported as ISO 8601 UTC.

### 3.7 `audit/{eventId}`

| Field | Notes |
| --- | --- |
| `actor` | `request.auth.uid` of the writer |
| `action` | `submit`, `assign`, `revoke`, `user`; `admin-grant`, `admin-revoke` and `relink` (Phase 09) are written only by the operator scripts, with `actor: "operator"` |
| `target` | The `{aid}` for submit, assign and revoke; the `{uid}` for `user`; the new account's `{uid}` for `relink` (`detail: {from, to}`, ID `relink__{old}__{new}`) |
| `at` | `== request.time` |
| `detail` | Optional, `user` events only (Phase 08): `{from, to, reason?}`. `from` and `to` must equal the account's status before and after the batch; `reason` is at most 500 characters and is required, non-blank, when `to` is `suspended`. |

Events cannot be updated or deleted by any client. The event ID formats in
§2 make each action recordable once; a second attempt at the same action
fails on the existing ID.

### 3.8 `reviewerIds/{reviewerId}` (Phase 08)

| Field | Notes |
| --- | --- |
| `uid` | The account that holds the pseudonym. The only field. |

Created by an admin in the same batch that first sets `users/{uid}.reviewerId`,
and only if that account had no pseudonym before. The rules check the
pair both ways: the user document after the batch must carry this
`reviewerId`, and a new `reviewerId` on a user document must have a
registry entry naming that user. Entries are never updated or deleted by
a client, so a pseudonym is never reused, even after suspension. Two
admins approving two accounts with the same pseudonym at the same time
cannot both succeed: the second create targets an existing document and
fails (administration test T19). The demo seed and the test seed write
the registry for every fixture account.

## 4. Validation mapped to rules

The `C` below is `assignment.citationIds`. `WS` is the explicit Unicode
whitespace class equal to the JavaScript trim set (`SECURITY.md` §4).

| Rule | Draft write | Submit write |
| --- | --- | --- |
| Structure | Allowed keys only; types (every map value a string, checked by a join/split round trip); enums; label and suggestion keys valid; `suggestions` values non-blank and `blankSuggestions` values blank; `missingOrder` consistent; no U+001E/U+001F; size bounds | Same |
| VAL-01 | — | verdict and statutesOnly in their enums |
| VAL-02 | — | `Needs changes` requires `nonBlank(note)` or `suggestions.size() > 0` |
| VAL-03 | — | `Unsure` requires `nonBlank(note)` |
| VAL-04 | — | `Approve` requires `labels.keys().hasAll(C)`; otherwise `C − labelKeys − suggestionKeys` is empty |
| VAL-05 | — | Every `missingReasons` value is non-blank (joined-regex check) |
| VAL-06 | — | `Approve` requires `missingOrder.size() == 0` |

Legacy returns the first failing message in the order VAL-01 to VAL-06. The
client keeps that order and messages. Rules return only allow or deny.

Size bounds (D2, approved for POC-A; none exist in legacy). Units are
UTF-16 code units: rules `String.size()` counts them (verified in the
emulator), and so does JavaScript `.length`, so the client and the rules
agree exactly.

| Field | Bound | Justification |
| --- | --- | --- |
| Note | 10,000 | About four pages of text. An overall note longer than that suggests the review should be split into suggestions. |
| `suggestions` plus `blankSuggestions`, joined | 60,000 | 56 citations plus 4 IRAC parts at about 1,000 each |
| Missing entries | 20 | The largest real question cites 28 provisions. 20 missing authorities on one answer would mean the answer should be rejected rather than patched. |
| Missing reasons plus citations, joined | 40,000 | 20 entries at about 2,000 each |

At these maxima a review is about 112 KB of ASCII text, or about 340 KB if
every character takes 3 bytes (Sinhala). That is well under Firestore's
1 MiB document limit. The bounds also cap rule evaluation and write cost
(S10).

Boundary tests (T7): each limit is accepted at the maximum and rejected one
unit above it, including a supplementary-plane character that counts as 2
units. These are technical safeguards, not legal rules; the research team
can change them with a new contract version.

Per-value bounds are enforced in the client only. RE2 caps repetition counts
at 1,000, so a per-value regex bound is impractical. The trusted bound is
the joined total.

## 5. State machine and concurrency

```text
(no review) --create draft--> draft --update (revision+1)--> draft
(no review) --create submitted + audit--> submitted
draft --update to submitted + audit (same batch)--> submitted   [terminal]
```

- Writes require an active user, an active assignment owned by the caller,
  and a matching dataset version (FR-034, SRS §6).
- Optimistic concurrency: the client writes `revision = known + 1`. If
  another tab already advanced the revision, rules deny the write and the
  client reloads, shows the conflict and offers recovery (FR-036).
- Idempotent submit: the audit ID is `submit__{aid}`. A retried submit
  after a successful commit is denied because the review is already
  submitted and the audit exists. The client then reads the review and, if
  the stored revision and payload match its own, shows success (FR-034,
  NFR-04).
- No client can delete a review or update a submitted one, including admins
  (FR-035). Revoking an assignment keeps both drafts and submissions. How
  retained drafts are handled is open (LQ-07).

## 6. Import (FR-044, FR-045)

Built in Phase 06 as `draftly-portal-ops dataset prepare|import|verify`
(`PHASE_06_REPORT.md`). The steps below are the design; differences as
built:

- step 1 imports `build.py` and redirects `OUTPUT` instead of redirecting
  its output
- step 2 also recomputes the corpus fingerprint and every corpus file hash
- step 4 writes an artifact first; the import re-verifies the artifact and
  writes it with a transaction-guarded, one-way activation and an
  `audit/dataset-activate__{v}` event
- step 5 uses the Firestore fallback (§3.4A) while D1 is open

Measured: 4,960 writes for a first import, 0 for a repeat, and about 9,900
reads for read-back verification.

1. Run `build.py` with its output redirected to a temporary directory.
   `qa/application/` is not modified, and the generated bundle is the
   import source.
2. Recompute the fingerprint and draft hash from `qa/data/`; check counts
   (144 distinct questions); check that every claim citation resolves and
   every citation section and instrument resolves or carries an
   unavailable-source status.
3. Split each question into a reviewer-visible document and an agent-notes
   document. Compute `citationIds`.
4. Write in batches as `state: staged`, then verify a read-back hash of
   every document against the manifest, then activate. Reruns are
   idempotent because IDs are deterministic. A write into an `active`
   dataset is refused.
5. Write the static corpus files for D1 under the versioned path.

The import costs about 289 writes: 144 question documents, 144 agent-notes
documents and 1 dataset document. The D1 fallback adds about 4,700.

## 7. Export (FR-042, FR-043, SRS 6.1)

Implemented in POC-B: `contract/src/export.ts` holds the logic, and
`scripts/src/export.ts` is the operator script. It is tested against legacy
`review.js` in T12 (`POC_B_REPORT.md`).

| Output | Content |
| --- | --- |
| `draftly-review-<reviewerId>.json` | v1 envelope per reviewer, same keys and key order as legacy `exportData`; legacy file name and `JSON.stringify(data, null, 2)` formatting |
| `draftly-review-<reviewerId>.csv` | Legacy `toCsv()` ported byte-for-byte: header, row types, BOM, CRLF, quoting and formula-injection guard |
| `draftly-export-v2-<datasetVersion>.json` | Canonical schema 2: every reviewer's independent reviews, plus `datasetVersion`, `state`, `revision` and nanosecond timestamps |
| `manifest.json` | Dataset provenance, export time, filters, ordering rule, counts and SHA-256 of every file |

Semantics:

- Submitted reviews only by default. Drafts are included only with
  `--include-drafts`, and carry `submittedAt: null` as in legacy (FR-043).
- **D4:** the JSON `suggestions` object merges `suggestions` and
  `blankSuggestions`, so empty and whitespace-only entries appear exactly as
  legacy stored them. The CSV omits them, as legacy does.
- **D9 (pending research lead confirmation):** labels and suggestions are
  ordered by the question's citation order, then IRAC order. Missing
  authorities keep their entered order. Exports are byte-identical across
  runs (NFR-14).
- **Timestamps:** v1 uses the legacy form (`toISOString()`, millisecond
  precision, UTC) from server time. v2 keeps the exact nanosecond value.
  Legacy client-clock timestamps are replaced by trusted server time
  (FR-034).
- **Identity:** reviewers appear only by pseudonymous `reviewerId`. The
  export refuses accounts without one and never writes emails or UIDs
  (NFR-03).
- **Safety:** output directories must be outside any Git work tree and
  empty. Files are written with mode `0600`.

## 8. Indexes

The expected queries are:

- `assignments` where `uid ==` and `datasetVersion ==`
- `reviews` where `uid ==` and `datasetVersion ==`
- admin `count()` by `datasetVersion` and `state`

Phase 08 adds `firebase/firestore.indexes.json` (referenced from
`firebase.json`) with the composite indexes the admin pages need:

| Collection | Fields | Used by |
| --- | --- | --- |
| `reviews` | `uid`, `datasetVersion`, `updatedAt` desc | Last activity per reviewer |
| `audit` | `action`, `at` desc | Audit history filtered by action |
| `assignments` | `datasetVersion`, `active` | Overview totals |
| `assignments` | `uid`, `datasetVersion`, `active` | Per-reviewer counts |
| `assignments` | `datasetVersion`, `questionId`, `active` | Coverage |
| `reviews` | `datasetVersion`, `state` | Overview totals |
| `reviews` | `uid`, `datasetVersion`, `state` | Per-reviewer counts |
| `reviews` | `datasetVersion`, `questionId`, `state` | Coverage |

The emulator does not enforce composite indexes, so this file is
unverified until it is deployed to the controlled project (Phase 10).

Phase 06 listens on `assignments` and `reviews` with `uid ==` only and
filters by dataset version in the client, which needs only the automatic
single-field index.

## 9. Traceability

| Section | SRS IDs |
| --- | --- |
| §3.1 | FR-002, FR-003, FR-004, FR-016, NFR-03 |
| §3.2–3.4 | FR-012, FR-013, FR-020, FR-025, FR-044, FR-045 |
| §3.5 | FR-010, FR-011, FR-040 |
| §3.7, §3.8 | FR-003, FR-004, FR-040, FR-046, NFR-03 |
| §3.6, §4 | FR-030, FR-031, FR-032, VAL-01 to VAL-06 |
| §5 | FR-033 to FR-036, FR-046, NFR-04 |
| §6 | FR-044, FR-045 |
| §7 | FR-042, FR-043, NFR-03, NFR-14, D4, D9 |
