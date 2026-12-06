# Legal QA review portal: implementation plan

| Field | Value |
| --- | --- |
| Status | Phase 02 approved as the development baseline (2026-12-06). Phase 03 delivered for approval. Owners and dates are not set. |
| Date | 2026-12-06 |
| Branch | `feature/legal-annotation-portal` (pushed; PR #27 open, not merged) |

Every phase ends at an approval gate. Nothing is pushed, merged, deployed,
or created in the cloud without explicit approval for that step.

## 1. Roadmap

Revised on 2026-12-04 after the POC-A review. SRS §11 numbers the work
differently; its phases map onto these.

| Phase | Deliverable | Exit criterion | Main SRS IDs | Status |
| --- | --- | --- | --- | --- |
| 00 Reverse engineering | Legacy analysis | Bundle rebuild verified | §2 | Done (browser workflow not exercised) |
| 01 SRS | `SRS.md` | Research-team approval checklist | All | Prepared |
| 02-A Architecture and security feasibility | ADRs, rules POC | 85 rules tests, headroom at least 20% | §8, NFR-01, NFR-02 | Done; Phase 02 approved as baseline |
| 02-B Export, backup and recovery feasibility | Contract package, operator scripts | Export parity, verified restore, damaged-backup rejection | FR-042–FR-045, NFR-10 | Done and accepted (`POC_B_REPORT.md`) |
| 03 Design system and UI/UX specification | `DESIGN_SYSTEM.md`, `UI_UX_SPECIFICATION.md` (wireframes, flows, states, AC), ADR-011, ADR-012 | Approved; ideally walked through with a representative reviewer | FR-001–FR-046, NFR-03–NFR-13 | Approved 2026-12-06 (ADR-012 conditionally; D11 CLI exports) |
| 04 Frontend project initialization | `frontend` workspace, design system, routing, session lifecycle, lint, typecheck, CI | All gates pass (`PHASE_04_REPORT.md` §5) | NFR-09 | Approved 2026-12-06 |
| 05 Landing page and Google authentication | Landing, sign-in, access states, admin claim script | T1–T3 in CI; account-switch test | FR-001–FR-006 | Approved 2026-12-06 (`PHASE_05_REPORT.md`) |
| 06 Research dataset integration | Import script, dataset versioning, corpus delivery (D1) | Import idempotent; counts and hashes verified | FR-044, FR-045 | Approved 2026-12-06 (`PHASE_06_REPORT.md`). Corpus stays in Firestore until D1 is decided. |
| 07 Lawyer annotation workspace | Queue, reading pane, evidence, review controls, autosave (D3), submit | T4–T11 plus UI tests | FR-010–FR-038 | Approved 2026-12-06 (`PHASE_07_REPORT.md`), including option B for admin revocation. |
| 08 Administration and research exports | Approvals, assignments, progress, export UI over the POC-B scripts | Reconciliation with fixtures | FR-040–FR-047 | Approved 2026-12-06 (`PHASE_08_REPORT.md`). Exports CLI only (D11). `relink` built in Phase 09. |
| 09 Production quality and security testing | End-to-end, accessibility, performance, CSP, secret scan | All P0 criteria evidenced | §10, NFR-05, NFR-07, NFR-12 | Delivered 2026-12-06 (`PHASE_09_REPORT.md`); awaiting approval. Not all P0 criteria can be evidenced without the cloud project (report §11). |
| 10 Firebase deployment | Controlled project, rules and hosting deploy, runbooks, R10 check | Deployment test; restore drill; named owner | NFR-01, NFR-10, NFR-11 | Not approved |
| 11 Lawyer pilot and evaluation | Controlled pilot | SRS §10 pilot exit | — | Not approved |

## 2. Phase 02 and Phase 03 status

| Step | Action | Status |
| --- | --- | --- |
| 2.1 | Install local tools (§3) | Done 2026-12-04, user-level, approved |
| 2.2 | POC-A: rules and emulator tests | Done: 85 of 85 passed (`POC_A_REPORT.md`) |
| 2.3 | POC-B: export, backup and restore (T12, T13); import moved to Phase 06 | Done and accepted: 131 of 131 tests (`POC_B_REPORT.md`) |
| 2.4 | Architecture approval | Phase 02 approved as the development baseline (2026-12-06) |
| 3.1 | Read-only design review of draftly-platform `b7b7591` | Done; findings in `DESIGN_SYSTEM.md` §1 |
| 3.2 | `DESIGN_SYSTEM.md`: tokens, Tailwind v4 theme, typography and licences, components, measured contrast | Delivered |
| 3.3 | `UI_UX_SPECIFICATION.md`: routes, state catalogue, flows, 15 page specs with wireframes and AC, accessibility, traceability, legacy parity | Delivered |
| 3.4 | ADR-011 (frontend architecture), ADR-012 (operations) | Delivered |
| 3.5 | Regression suite and documentation lint | Run 2026-12-06 (results in `TEST_PLAN.md`) |
| 3.6 | Approval of Phase 03 | Waiting |

## 2A. Phase 04 to 09 work breakdown

Each task maps to the page acceptance criteria (AC) in
`UI_UX_SPECIFICATION.md` and the tests in `TEST_PLAN.md` §7.

| Phase | Task | Done when | AC and tests |
| --- | --- | --- | --- |
| 04 | Add `frontend` workspace: Vite, React, strict TypeScript; dependencies pinned under the two-week rule | `npm ci`, `typecheck`, `build` pass with `ignore-scripts=true` (ADR-011 §13.7) | — |
| 04 | Copy fonts and OFL files; verify the SHA-256 values in `DESIGN_SYSTEM.md` §5; write `assets/README.md` | Checksums match | U-U9 |
| 04 | `tokens.css` and `globals.css` per `DESIGN_SYSTEM.md` §3–§4; lint rule against shadcn token classes and bare `rounded` | Lint fails on a planted violation | U-U10 |
| 04 | Primitives from `DESIGN_SYSTEM.md` §6.1 with component tests and axe | Each primitive has keyboard and axe tests | U-C1–U-C6 |
| 04 | ESLint import boundaries (ADR-011 §13.1), Prettier, CI workflow (`npm ci`, lint, typecheck, unit, rules tests in the emulator, build, `npm audit` with allowlist) | CI green on the branch | NFR-09 |
| 05, 07 | Move the Zod document schemas (Phase 05) and the guide v1 text (Phase 07) into `contract` when first used (moved from Phase 04, `PHASE_04_REPORT.md` E5) | Guide text equals legacy (U-U8) | P10-1 |
| 05 | `lib/firebase.ts` (memory cache, emulator wiring), `SessionProvider`, guards, P01–P04, P11 | P01–P04, P11 AC | U-E1–U-E3, U-E7 |
| 05 | Operator script `set-admin` (custom claim), emulator only until Phase 10 | Claim visible to the guard | T1 |
| 06 | Import script from `build.py` output (DATABASE_DESIGN §6); `CorpusSource` with the Firestore fallback (and static output if D1 is approved) | Import idempotent; counts and hashes verified | FR-044, FR-045 |
| 07 | `ReviewerDataProvider`, P05, P06, P07, P08, P09, P10; `useReviewEditor` and autosave scheduler | P05–P10 AC | U-U1–U-U7, U-E4–U-E6, U-E8–U-E10, U-R1 |
| 08 | P12–P17 and the P09-3 own export; P15 as a CLI guide (D11). `relink` script (ADR-012 §14.2) still to do: it must also move the `reviewerIds/` registry entry. | P12–P17 AC | U-E11, U-E12 (as F-E35 to F-E41) |
| 09 | Accessibility, browser and performance passes; CSP; secret and bundle scans | All P0 AC evidenced | U-A1–U-A5, NFR-05, NFR-12 |

Phase 10 is blocked until all of these are in place:

- a project owner is named (OQ-02) and the region decided (D6)
- the backup key custodian is nominated by the research lead (R13)
- the privacy notice is approved (LQ-08)
- the ADR-012 §14.3 checks pass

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
