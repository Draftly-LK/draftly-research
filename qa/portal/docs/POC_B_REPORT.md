# POC-B report: export, backup and recovery feasibility

| Field | Value |
| --- | --- |
| Date | 2026-12-04 |
| Branch | `feature/legal-annotation-portal` (local only) |
| Scope | Phase 02-B: legacy-compatible export, encrypted backup, verified restore, dependency assessment. Emulator and synthetic data only; no cloud project, no billing, no frontend. |
| Result | 131 of 131 tests passed in one run: 46 new POC-B tests and the full POC-A regression. Typecheck clean. |
| Verdict | Export, backup and restore are feasible on Firebase Spark without paid services, subject to the conditions in §2 |

## 1. Summary

**Export fidelity.** Reviews were written through the client SDK under the
real rules, then exported by the operator script. The v1 JSON equals
legacy `review.js` `exportData()` on the same reviews, with the same
review-level key order. The CSV is byte-identical to legacy `toCsv()` of
the same data, and holds the same rows as legacy output; only row order
differs, by decision D9. Blank suggestions survive in JSON and are omitted
from CSV, as in legacy (D4). The formula-injection guard is unchanged:
500 adversarial exports produced CSV byte-identical to legacy.

**Round trips.** All 3,000 random reviews passed the Firestore
representation round trip in both directions without loss. That includes
blank and whitespace-only suggestions, the order of missing authorities,
Unicode, and 0 to 56 citations.

**Backup and restore.** A restore into an empty emulator reproduced every
document exactly. Paths, counts, per-document hashes and value types all
matched, including nanosecond timestamps, int versus double, bytes, geo
points and references. After restore, the rules still enforce reviewer
isolation, submitted-review immutability and agent-note blinding, and a
restored draft accepts the next optimistic revision. That last check
proves integers come back as integers.

**Damaged input.** Eleven kinds of damaged, forged or incompatible backup
are rejected before any write, and the database stays empty. An
interrupted restore resumes to a verified, identical state.

**Regression.** POC-A still passes in full. The rules were not changed, so
evaluation headroom is unchanged at 29% (gate: at least 20%).

**Dependencies.** All 20 `npm audit` entries trace to 6 root causes in dev
and test tooling. None is on the operator-script runtime path, and no
compatible fix exists upstream. One real hardening step was applied:
dependency install scripts no longer run (§5).

## 2. Verdict and conditions

POC-B meets the Phase 02-B goals. Remaining conditions:

1. **D9:** the research lead confirms deterministic CSV row ordering.
2. **Backup key custody (R13):** name a custodian and a sealed second copy
   before real data exists.
3. **Restore drill on the real project before the pilot (R10, R14).** Run
   the same backup and restore against the controlled Firebase project
   (Phase 10), including Firebase Auth considerations.
4. **Dependency re-check triggers (§5):** a `firebase-tools` release that
   moves to `tar` 8, and an `@firebase/firestore` release that moves past
   `grpc-js` 1.9.

## 3. What was built

| Path | Purpose |
| --- | --- |
| `contract/src/review.ts` | Enums, `validation()` (exact legacy port), `isBlank()`, D9 `orderKeys()` |
| `contract/src/storage.ts` | `toStored()` and `fromStored()`: Firestore representation to and from legacy fields (D4) |
| `contract/src/export.ts` | `exportV1()` (legacy envelope), `exportV2()` (canonical, lossless), `toCsv()` (exact legacy port), timestamp formats |
| `scripts/src/cli.ts` | `draftly-portal-ops keygen \| backup \| verify \| restore \| export`; runs on Node 24 type stripping |
| `scripts/src/backup.ts` | Backup payload and manifest, validation, restore with resume and read-back verification |
| `scripts/src/export.ts` | Research export: v1 JSON and CSV per reviewer, v2 JSON, manifest with checksums |
| `scripts/src/lib/` | Emulator and project guard, Git work-tree guard, typed canonical serialization, AES-256-GCM sealing, relationship checks |
| `.npmrc` | `ignore-scripts=true` (§5) |
| `.gitignore` | Added backup, key, export and PEM patterns |

The POC-A test harness now imports `toStored()` and `isBlank()` from
`contract`, so the legacy rules exist in exactly one TypeScript place
(NFR-09). T5 parity is now three-way: legacy `review.js`, `contract` (exact
message text) and the Firestore rules.

## 4. Results

| Test ID | Area | Tests | Result | Main SRS IDs |
| --- | --- | --- | --- | --- |
| T12 | Storage round trips, D9 ordering, CSV and export parity (unit) | 9 | Passed | FR-030, FR-042, FR-043, NFR-12, NFR-14 |
| T5 | Contract `validation()` messages equal legacy on 5,000 reviews (unit) | 1 | Passed | NFR-09 |
| T12 | Export fidelity through the emulator and operator script | 14 | Passed | FR-034, FR-042, FR-043, FR-045, NFR-03, NFR-12, NFR-14 |
| T13 | Backup, restore, damaged inputs, guards, CLI | 22 | Passed | NFR-10, NFR-02, NFR-03, FR-010, FR-025, FR-035, FR-045 |
| T1–T11, T14 | POC-A regression (unchanged rules) | 85 | Passed | See `POC_A_REPORT.md` |

### 4.1 Rejected backup inputs (T13)

Each case was rejected with the error code shown, and nothing was written.

| Input | Rejected as |
| --- | --- |
| One flipped ciphertext byte | `CORRUPTED` (GCM authentication) |
| Truncated at three different lengths | `CORRUPTED` or `TRUNCATED` |
| Modified header field (IV) | `CORRUPTED` (header is authenticated data) |
| Different key | `WRONG_KEY` |
| A document removed, manifest unchanged | `INCOMPLETE` |
| A duplicated document | `DUPLICATE` |
| Document content changed | `INTEGRITY` (document hash) |
| Content changed and document hash recomputed | `INTEGRITY` (set hash) |
| File version 2, payload format 2, data model `portal-data-9` | `INCOMPATIBLE_VERSION` |
| Assignment removed, so a review is orphaned (consistent manifest) | `RELATIONSHIPS` |
| Backup from another project | `PROJECT_MISMATCH` |

Restore also refuses a database that already holds data
(`TARGET_NOT_EMPTY`), and refuses to start while a different restore is in
progress (`RESTORE_IN_PROGRESS`).

An interrupted restore was simulated by stopping after 2 batches of 5
documents. A second run resumed (`resumed: true`), and the restored data
matched the original hashes exactly.

### 4.2 Guards against unsafe or unauthorized operation (T13)

- The scripts refuse to run without `FIRESTORE_EMULATOR_HOST`, and refuse
  any project ID that does not start with `demo-`.
- Backups, keys and exports are refused inside any Git work tree. Key files
  readable by other users are refused. Existing keys and backups are never
  overwritten.
- `git check-ignore` confirms that keys, `.dbk` backups, `backups/`,
  `exports/`, legacy export file names, service-account JSON, `.env*` and
  `reports/raw/` are all ignored under `qa/portal/`.
- Clients, including admins, can neither read nor write the `_restore`
  markers.
- Backup files are mode `0600`, and their bytes contain neither a canary
  note nor any email address.

## 5. Dependency vulnerability assessment

`npm audit` reports 20 entries: 6 high and 14 moderate, none critical.
Adding `firebase-admin` 14.5.1 added none. The entries reduce to six root
causes:

| Root cause | Severity | Installed (via) | Fixed in | Compatible fix? | Exposure here | Decision |
| --- | --- | --- | --- | --- | --- | --- |
| `@grpc/grpc-js` (GHSA-m9gg-hp2v-232j, CVSS 7.4; GHSA-f596-whhp-79r4, 3.7) | High | 1.9.16 (`@firebase/firestore` Node build, used only by the rules tests; pinned `~1.9.0` in its latest release 4.20.0) | 1.13.6 | No. npm's only suggestion is downgrading `firebase` to 9.14.0. | Both advisories affect gRPC **servers** (certificate auth context, server error text). We use it only as a client to a local emulator. The browser build of the Firebase SDK does not use gRPC. The operator scripts use `grpc-js` 1.14.7, which is fixed. | Accept; re-check on each `firebase` update |
| `tar` (19 advisories: symlink and path escape on extraction, PAX parsing, memory and CPU exhaustion) | High | 7.5.24 (`firebase-tools` requires `^7.5.21`, including the latest 15.38.1) | 8.0.2 (major) | No | Exploitable only when extracting an attacker-controlled archive. No workflow here extracts archives; the Firestore emulator is a JAR fetched by `firebase-tools` over HTTPS. | Accept; never run `firebase-tools` on untrusted archives; re-check when it moves to `tar` 8 |
| `uuid` (GHSA-w5hq-g745-h8pq) | Moderate | 9.0.1 (`gaxios` 6 via `firebase-tools`) | 11.1.1 | No | Needs a caller-supplied buffer to v3/v5/v6; not reachable with untrusted input in our use | Accept |
| `glob` / `minimatch` (GHSA-3g3m-2fjr-6pw4, GHSA-g3hv-75wg-m249, GHSA-c859-jr93-m5j4) | Moderate | glob 10.x via `firebase-tools` (archiver, exegesis, rimraf) | glob 13.0.7 (major) | No | Glob patterns come from our own configuration; the deploy packaging paths are unused before Phase 10 | Accept; re-check before Phase 10 deploys |
| `@opentelemetry/core` (GHSA-8988-4f7v-96qf) | Moderate | <2.8 (`@google-cloud/pubsub` via `firebase-tools`) | 2.8.0 | No | The Pub/Sub emulator is not used | Accept |

The 4 other high entries (`firebase`, `@firebase/firestore`,
`@firebase/firestore-compat`, `@firebase/rules-unit-testing`) and the 10
other moderate entries are packages flagged only because they depend on
the root causes above.

**Operator runtime path.** The dependency tree of the `scripts` workspace,
which will hold real credentials from Phase 05, contains none of the
vulnerable versions: `grpc-js` 1.14.7, `gaxios` 7.3.1 and 8.3.3, and no
`tar`, `uuid`, `glob`, `minimatch` or OpenTelemetry.

**Fix applied.** npm 11.21 warned that three dependencies' install scripts
were "not covered by allowScripts", but it still ran them. The `re2`
native binary was built locally even though the package does not ship it.
`qa/portal/.npmrc` now sets `ignore-scripts=true`. After a clean `npm ci`,
no install script ran and all 131 tests passed, so nothing in this project
depends on those scripts. This narrows the main supply-chain path for
developer machines and CI.

**Not done, deliberately.** `npm audit fix --force` would downgrade
`firebase` to 9.14.0, `firebase-tools` to 13.11.2 and
`@firebase/rules-unit-testing` to 2.0.7, years-old releases that break this
toolchain. Non-forced `npm audit fix` would change only `gcp-metadata`
(8.1.4 to 8.1.2) and leave all 20 entries. Overrides that force `tar` 8 or
`grpc-js` 1.13 under packages that declare otherwise were not applied:
their benefit here is nil and they would put untested versions under the
emulator tooling.

**From Phase 04:** CI runs `npm ci` (which honours `ignore-scripts`) and
`npm audit`. These advisories are allowlisted with a review date, and any
new advisory fails the build.

## 6. Limitations

- Emulator only. Production quota behaviour, billing and restore time on a
  real project are not measured (R1, R10). The restore drill must be
  repeated on the controlled project in Phase 10.
- Firebase Auth accounts are outside Firestore and are not backed up.
  Restoring into a different project is refused because Google-provider
  UIDs differ per project (R14).
- Whoever holds the backup key can create a consistent forged backup.
  Integrity depends on keeping the key secret (R13).
- The Admin SDK cannot write an integral double. JavaScript clients never
  create one, and restore verification fails loudly if one ever appears.
- Dataset import (FR-044) is Phase 06. POC-B exports from data written by
  the rules-tested client paths.
- Export ordering (D9) is pending research lead confirmation. Content is
  identical to legacy; only row order differs.

## 7. Development failures and fixes

No product code or rule was weakened to make a test pass. Three things were
corrected during development:

1. **A wrong test expectation.** The expected value of a nanosecond
   timestamp was miscalculated by hand. It was re-checked independently
   with Python `datetime` and corrected.
2. **A test that depended on run order.** The CLI test backed up an empty
   database left behind by earlier tests. It now restores known data
   first and asserts the exact document count.
3. **A wrong assumption about npm.** I had assumed npm 11 blocks
   dependency install scripts. Checking showed it only warns. This led to
   the `.npmrc` fix in §5.

## 8. Reproduction

```bash
cd qa/portal
export PATH="$HOME/.local/opt/node24/bin:$HOME/.local/opt/jre21/bin:$PATH" JAVA_HOME="$HOME/.local/opt/jre21"
npm ci
npm run typecheck
npm test           # POC-A and POC-B against the emulator (131 tests)
npm run test:unit  # contract only, no emulator
```

Operator CLI against a running emulator. Paths must be outside the
repository:

```bash
npm run ops -- keygen  --out ~/draftly-keys/team.key
npm run ops -- backup  --project demo-draftly-portal --key ~/draftly-keys/team.key --out ~/draftly-backups/b1.dbk
npm run ops -- verify  --key ~/draftly-keys/team.key --in ~/draftly-backups/b1.dbk
npm run ops -- export  --project demo-draftly-portal --dataset demo-ds-1 --out ~/draftly-exports/run1
```

Raw evidence (Vitest JSON and the console log) is written to
`qa/portal/reports/raw/`, which Git ignores.

## Appendix A. POC-B tests and requirement mapping

Generated from the Vitest JSON report of the final run on 2026-12-04 (`reports/raw/poc-b-vitest.json`). The 85 POC-A tests are listed in `POC_A_REPORT.md` Appendix A.

| Test ID | SRS and decision IDs | File | Test | Result |
| --- | --- | --- | --- | --- |
| T12 | FR-030, FR-042, D4 | `contract/test/contract.test.ts` | 3,000 random reviews survive toStored -> fromStored without loss | passed |
| T12 | D4 | `contract/test/contract.test.ts` | blank and whitespace-only suggestions are kept verbatim, separate from non-blank ones | passed |
| T12 | FR-042 | `contract/test/contract.test.ts` | a v1 export review converts back to the identical stored body | passed |
| T12 | FR-042 | `contract/test/contract.test.ts` | inconsistent stored data is refused rather than exported wrongly | passed |
| T12 | D9, NFR-14 | `contract/test/contract.test.ts` | labels and suggestions are ordered by citation order, then IRAC, whatever the insertion order | passed |
| T12 | FR-042 | `contract/test/contract.test.ts` | contract toCsv is byte-identical to legacy toCsv on 500 adversarial exports | passed |
| T12 | FR-042, NFR-12 | `contract/test/contract.test.ts` | formula-injection protection is preserved | passed |
| T12 | FR-042, FR-043, D4 | `contract/test/contract.test.ts` | exportV1 matches legacy exportData semantically for submitted reviews | passed |
| T12 | FR-034 | `contract/test/contract.test.ts` | timestamps: legacy millisecond ISO form and lossless nanosecond form | passed |
| T5 | NFR-09 | `contract/test/contract.test.ts` | contract validation() returns legacy messages for 5,000 random reviews | passed |
| T13 | NFR-10, NFR-03 | `scripts/test/backup.test.ts` | the backup is encrypted, private to the owner and covers every document | passed |
| T13 | NFR-10, FR-045 | `scripts/test/backup.test.ts` | restore into an empty database reproduces every document exactly (counts, hashes, types) | passed |
| T13 | FR-035, FR-010, FR-025 | `scripts/test/backup.test.ts` | after restore: isolation, immutability, blinding and int types still hold under the rules | passed |
| T13 | NFR-10 | `scripts/test/backup.test.ts` | restore refuses a database that already holds data, and changes nothing | passed |
| T13 | NFR-10 | `scripts/test/backup.test.ts` | an interrupted restore resumes to a verified, identical state; another backup cannot start meanwhile | passed |
| T13 | NFR-10 | `scripts/test/backup.test.ts` | restore markers are invisible to clients and excluded from later backups | passed |
| T13 | — | `scripts/test/backup.test.ts` | corrupted ciphertext (one flipped byte) | passed |
| T13 | — | `scripts/test/backup.test.ts` | truncated file (incomplete copy) | passed |
| T13 | — | `scripts/test/backup.test.ts` | modified header (bound as authenticated data) | passed |
| T13 | NFR-02 | `scripts/test/backup.test.ts` | wrong key | passed |
| T13 | — | `scripts/test/backup.test.ts` | incomplete backup: a document removed (manifest unchanged) | passed |
| T13 | — | `scripts/test/backup.test.ts` | duplicate records | passed |
| T13 | — | `scripts/test/backup.test.ts` | tampered document content (hash no longer matches) | passed |
| T13 | — | `scripts/test/backup.test.ts` | tampered document with a recomputed hash (manifest set hash no longer matches) | passed |
| T13 | — | `scripts/test/backup.test.ts` | incompatible versions: file format, payload format and data model | passed |
| T13 | — | `scripts/test/backup.test.ts` | broken relationships (a review whose assignment is missing) are refused | passed |
| T13 | — | `scripts/test/backup.test.ts` | a backup from another project is refused (Auth UIDs would not match) | passed |
| T13 | NFR-01, NFR-02 | `scripts/test/backup.test.ts` | scripts refuse to run without the emulator or against a non-demo project | passed |
| T13 | NFR-02 | `scripts/test/backup.test.ts` | backups and keys cannot be written inside the Git work tree | passed |
| T13 | NFR-02 | `scripts/test/backup.test.ts` | a key file readable by other users is refused; existing files are never overwritten | passed |
| T13 | NFR-02 | `scripts/test/backup.test.ts` | Git ignores credential, backup, key and export file patterns inside qa/portal | passed |
| T13 | NFR-10 | `scripts/test/backup.test.ts` | the CLI runs on Node type stripping: keygen, backup and verify | passed |
| T12 | FR-042, SRS-6.1 | `scripts/test/export.test.ts` | rev-a: v1 JSON equals legacy exportData() on the same reviews (submitted only) | passed |
| T12 | FR-042, D9 | `scripts/test/export.test.ts` | rev-a: CSV equals legacy toCsv() byte for byte on the exported data, and row-for-row on legacy data | passed |
| T12 | FR-042, SRS-6.1 | `scripts/test/export.test.ts` | rev-b: v1 JSON equals legacy exportData() on the same reviews (submitted only) | passed |
| T12 | FR-042, D9 | `scripts/test/export.test.ts` | rev-b: CSV equals legacy toCsv() byte for byte on the exported data, and row-for-row on legacy data | passed |
| T12 | D4 | `scripts/test/export.test.ts` | blank suggestions are kept in JSON and omitted from CSV, exactly as legacy | passed |
| T12 | NFR-12 | `scripts/test/export.test.ts` | formula-like text is neutralised in CSV and exact in JSON | passed |
| T12 | NFR-14, D9 | `scripts/test/export.test.ts` | exports are deterministic: a second export is byte-identical | passed |
| T12 | FR-042, NFR-14 | `scripts/test/export.test.ts` | manifest reconciles counts and file checksums; dataset provenance preserved | passed |
| T12 | FR-043 | `scripts/test/export.test.ts` | drafts are excluded by default and included only on request, marked with submittedAt null | passed |
| T12 | FR-034, FR-045 | `scripts/test/export.test.ts` | canonical v2 keeps exact timestamps, state, revision and dataset version | passed |
| T12 | NFR-03, SRS-6.1 | `scripts/test/export.test.ts` | exports contain pseudonyms only, never emails or UIDs | passed |
| T12 | NFR-02 | `scripts/test/export.test.ts` | refuses an output directory inside the Git work tree | passed |
| T12 | — | `scripts/test/export.test.ts` | refuses a non-empty output directory | passed |
| T12 | NFR-03 | `scripts/test/export.test.ts` | refuses to export reviews of an account without a pseudonymous reviewer ID | passed |
