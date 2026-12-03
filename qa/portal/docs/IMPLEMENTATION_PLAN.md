# Legal QA review portal: implementation plan

| Field | Value |
| --- | --- |
| Status | Proposed. Owners and dates are not set. |
| Date | 2026-12-04 |
| Branch | `feature/legal-annotation-portal` (local only) |

Every phase ends at an approval gate. Nothing is pushed, merged, deployed,
or created in the cloud without explicit approval for that step.

## 1. Roadmap

Revised on 2026-12-04 after the POC-A review. SRS §11 numbers the work
differently; its phases map onto these.

| Phase | Deliverable | Exit criterion | Main SRS IDs | Status |
| --- | --- | --- | --- | --- |
| 00 Reverse engineering | Legacy analysis | Bundle rebuild verified | §2 | Done (browser workflow not exercised) |
| 01 SRS | `SRS.md` | Research-team approval checklist | All | Prepared |
| 02-A Architecture and security feasibility | ADRs, rules POC | 85 rules tests, headroom at least 20% | §8, NFR-01, NFR-02 | Done; ADRs conditionally approved |
| 02-B Export, backup and recovery feasibility | Contract package, operator scripts | Export parity, verified restore, damaged-backup rejection | FR-042–FR-045, NFR-10 | Done (`POC_B_REPORT.md`); awaiting review |
| 03 Design system and UI/UX specification | `DESIGN_SYSTEM.md`, `UI_UX_SPECIFICATION.md`, wireframes | Reviewed with a representative reviewer if available | FR-005–FR-024, NFR-07 | Next |
| 04 Frontend project initialization | `frontend` workspace, lint, typecheck, CI | CI green | NFR-09 | Not started |
| 05 Landing page and Google authentication | Landing, sign-in, access states, admin claim script | T1–T3 in CI; account-switch test | FR-001–FR-006 | Not started |
| 06 Research dataset integration | Import script, dataset versioning, corpus delivery (D1) | Import idempotent; counts and hashes verified | FR-044, FR-045 | Not started |
| 07 Lawyer annotation workspace | Queue, reading pane, evidence, review controls, autosave (D3), submit | T4–T11 plus UI tests | FR-010–FR-038 | Not started |
| 08 Administration and research exports | Approvals, assignments, progress, export UI over the POC-B scripts | Reconciliation with fixtures | FR-040–FR-047 | Not started |
| 09 Production quality and security testing | End-to-end, accessibility, performance, CSP, secret scan | All P0 criteria evidenced | §10, NFR-05, NFR-07, NFR-12 | Not started |
| 10 Firebase deployment | Controlled project, rules and hosting deploy, runbooks, R10 check | Deployment test; restore drill; named owner | NFR-01, NFR-10, NFR-11 | Not approved |
| 11 Lawyer pilot and evaluation | Controlled pilot | SRS §10 pilot exit | — | Not approved |

## 2. Phase 02 status

| Step | Action | Status |
| --- | --- | --- |
| 2.1 | Install local tools (§3) | Done 2026-12-04, user-level, approved |
| 2.2 | POC-A: rules and emulator tests | Done: 85 of 85 passed (`POC_A_REPORT.md`) |
| 2.3 | POC-B: export, backup and restore scripts against the emulator (T12, T13); import moved to Phase 06 | Done: 131 of 131 tests with the POC-A regression (`POC_B_REPORT.md`) |
| 2.4 | Architecture approval | ADR-001 to ADR-010 conditionally approved after POC-A; final sign-off after POC-B review |
| 2.5 | Local commits on `feature/legal-annotation-portal` | Done for POC-A and POC-B; no push |

## 3. Local tools

Installed on 2026-12-04 with the user's approval. Everything is at user
level under `~/.local/opt`, with no `sudo`, no global npm packages, and no
change to shell start-up files. Archives were checked against the
publishers' SHA-256 values before extraction.

| Tool | Version | Source | Notes |
| --- | --- | --- | --- |
| Node.js | 24.23.0 (LTS, supported to April 2028) | nodejs.org `latest-v24.x`, checked against `SHASUMS256.txt` | `~/.local/opt/node24`. `@firebase/rules-unit-testing` 6 requires Node 24.12 or later, so Node 22 would not work. |
| npm | 11.21.3 | Bundled with Node | — |
| Java | Temurin JRE 21.0.13.1 | Adoptium API, checked against its published checksum | `~/.local/opt/jre21`; the emulator needs Java 21 or later |
| Firebase CLI | 15.37.0 | Pinned dev dependency in `qa/portal/package.json` | Run with `npx`; no global install |
| uv | Not installed | — | Not needed for the portal |

To use the tools in a shell:

```bash
export PATH="$HOME/.local/opt/node24/bin:$HOME/.local/opt/jre21/bin:$PATH"
export JAVA_HOME="$HOME/.local/opt/jre21"
```

To remove them: `rm -rf ~/.local/opt/node24* ~/.local/opt/node-v24* ~/.local/opt/jre21 ~/.local/opt/jdk-21*`.

Dependency rule: exact pins only, and only versions that have been public
for at least two weeks. POC-A pins:

| Package | Version |
| --- | --- |
| `firebase-tools` | 15.37.0 |
| `@firebase/rules-unit-testing` | 6.0.0 |
| `firebase` | 13.4.0 |
| `vitest` | 5.1.1 |
| `typescript` | 6.0.3 |
| `@types/node` | 24.19.4 |
| `firebase-admin` (scripts workspace) | 14.5.1 |

TypeScript 7 exists but was not chosen; the decision is revisited in
Phase 04 once ESLint support is confirmed.

`npm audit` reports 20 entries (6 high, 14 moderate) from 6 root causes,
all in dev and test tooling and none on the operator-script runtime path.
The full assessment is in `POC_B_REPORT.md` §5 (R11).

## 4. POC files (created)

| Path | Content |
| --- | --- |
| `package.json`, `package-lock.json`, `.nvmrc` | Workspace root, exact dev-dependency pins, `engines.node >= 24.12.0` |
| `.gitignore` | `node_modules/`, emulator logs, `reports/raw/`, credential patterns |
| `firebase.json` | Firestore rules path and emulator only; no hosting, no `.firebaserc` |
| `tsconfig.json`, `vitest.config.ts` | Strict typecheck; serial test files on one emulator |
| `firebase/firestore.rules` | Rules (`SECURITY.md` §4) |
| `firebase/tests/support/env.ts` | Harness, synthetic actors and data, client write helpers |
| `firebase/tests/*.test.ts` | access, validation, parity, submission, limits, headroom |
| `contract/` | POC-B: shared review contract (`validation()`, storage conversion, v1 and v2 export, `toCsv()`) and its unit tests |
| `scripts/` | POC-B: operator CLI `draftly-portal-ops` (keygen, backup, verify, restore, export), libraries and emulator tests |

## 5. Working rules for every phase

- Small commits, each tied to requirement IDs. No push or merge without
  approval.
- No change to `qa/application/`, `qa/data/` or other research data.
- Legal semantics stay at baseline v1 until a decision in
  `LEGAL_OPEN_QUESTIONS.md` changes them, with a new guideline version.
- Run `npx markdownlint-cli2` on Markdown changes. The repository config
  does not glob `qa/`, so pass the paths explicitly:
  `npx markdownlint-cli2 "qa/portal/docs/*.md"` from the repository root.
