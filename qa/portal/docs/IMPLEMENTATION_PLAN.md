# Legal QA review portal: implementation plan

| Field | Value |
| --- | --- |
| Status | Proposed. Owners and dates are not set. |
| Date | 2026-12-04 |
| Branch | `feature/legal-annotation-portal` (local only) |

Every phase ends at an approval gate. Nothing is pushed, merged, deployed,
or created in the cloud without explicit approval for that step.

## 1. Phase numbering

This plan follows the team roadmap. SRS §11 numbers the same work
differently; the mapping is in the second column.

| Roadmap phase | SRS §11 | Deliverable | Exit criterion | Main SRS IDs |
| --- | --- | --- | --- | --- |
| 00 Reverse engineering | 00 | Legacy analysis | Done; bundle rebuild verified 2026-12-04. The browser workflow has not been exercised. | §2 |
| 01 SRS | 01 | `SRS.md` | Research-team approval checklist (SRS §11) | All |
| 02 Architecture and feasibility | 02 | These six documents; rules POC; ADR decision | POC gate passed (`TEST_PLAN.md` §5); ADR approved | §8, NFR-01, NFR-02 |
| 03 UI/UX specification | 03 | Page list, flows, wireframes, component inventory, accessibility notes | Reviewed with a representative reviewer if available | FR-005–FR-016, FR-020–FR-024, NFR-07 |
| 04 Project initialization | 04 | npm workspaces, `contract` package, Vite app shell, lint, typecheck, CI | CI green on lint, types, unit and rules tests | NFR-09 |
| 05 Authentication and authorization | 05 | Google sign-in, pending, active and suspended states, admin claim script, final rules | T1–T3 green in CI; account-switch test | FR-001–FR-006 |
| 06 Research data integration | 05 | Import script, dataset versioning, static corpus output | Import idempotent; counts and hashes verified | FR-044, FR-045 |
| 07 Annotation workspace | 06 | Queue, reading pane, evidence, review controls, autosave, submit | T4–T11 plus UI tests | FR-010–FR-038 |
| 08 Administration and exports | 07 | Approvals, assignments, progress, v1 and canonical export, backup | T12–T13; reconciliation with fixtures | FR-040–FR-047, NFR-10 |
| 09 Testing and security hardening | 08 | End-to-end, accessibility, performance, CSP, secret scan | All P0 criteria evidenced | §10, NFR-05, NFR-07, NFR-12 |
| 10 Deployment | 09 | Approved project, rules and hosting deploy, runbooks | Deployment test; restore drill; named owner | NFR-01, NFR-10, NFR-11 |
| 11 Lawyer pilot evaluation | 10 | Controlled pilot | Pilot exit criteria in SRS §10 | — |

Phases 05 and 06 can overlap after Phase 04, because import does not
depend on the UI.

## 2. Phase 02 status

The roadmap was revised on 2026-12-04 to: reverse engineering, SRS,
architecture documentation, development environment setup, Firebase
feasibility POC, final architecture approval, UI/UX specification,
production implementation, testing and security hardening, deployment,
lawyer pilot. The table in §1 keeps the finer phase split; the steps below
cover the current stages.

| Step | Action | Status |
| --- | --- | --- |
| 2.1 | Install local tools (§3) | Done 2026-12-04, user-level, approved |
| 2.2 | POC-A: rules and emulator tests | Done: 85 of 85 passed (`POC_A_REPORT.md`) |
| 2.3 | POC-B: import, export and backup scripts against the emulator (T12, T13) | Not started; needs approval |
| 2.4 | Final architecture approval (ADR sign-off) | Waiting for review of `POC_A_REPORT.md` and the six documents |
| 2.5 | Local commits on `feature/legal-annotation-portal` | Done for POC-A; no push |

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

TypeScript 7 exists but was not chosen; the decision is revisited in
Phase 04 once ESLint support is confirmed.

`npm audit` reports 6 high and 14 moderate advisories, all transitive
in dev-only tooling (R11).

## 4. POC-A files (created)

| Path | Content |
| --- | --- |
| `package.json`, `package-lock.json`, `.nvmrc` | Workspace root, exact dev-dependency pins, `engines.node >= 24.12.0` |
| `.gitignore` | `node_modules/`, emulator logs, `reports/raw/`, credential patterns |
| `firebase.json` | Firestore rules path and emulator only; no hosting, no `.firebaserc` |
| `tsconfig.json`, `vitest.config.ts` | Strict typecheck; serial test files on one emulator |
| `firebase/firestore.rules` | Rules (`SECURITY.md` §4) |
| `firebase/tests/support/env.ts` | Harness, synthetic actors and data, client write helpers |
| `firebase/tests/*.test.ts` | access, validation, parity, submission, limits, headroom |

## 5. Working rules for every phase

- Small commits, each tied to requirement IDs. No push or merge without
  approval.
- No change to `qa/application/`, `qa/data/` or other research data.
- Legal semantics stay at baseline v1 until a decision in
  `LEGAL_OPEN_QUESTIONS.md` changes them, with a new guideline version.
- Run `npx markdownlint-cli2` on Markdown changes. The repository config
  does not glob `qa/`, so pass the paths explicitly:
  `npx markdownlint-cli2 "qa/portal/docs/*.md"` from the repository root.
