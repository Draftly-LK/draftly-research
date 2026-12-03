# Paper Claim Audit Report

Date: 2026-10-09. Verdict: **WARN**. Independence: **same-family**. Acceptance: **provisional**.

All 35 main retrieval table cells match the raw results. The issues below concern counting units, comparison scope and missing raw evidence. No wrong platform count is proved by this audit.

## Actionable findings

1. **Line 398: use occurrences as the unit.** S7 misses 114 question-section occurrences across 46 distinct section IDs; two occurrences are reachable by a directed edge from a seed. Evidence: `benchmark/private-gold.jsonl`, `experiments/raw-rankings/main-test/S7_bundle.jsonl`, and `corpus/edges.jsonl` under `data/evaluvation/statutory-qa-v1/`.

2. **Line 398: identify the unpaired subsets.** S7 completes 9/21 enriched and 2/19 different unmodified questions. This is not a before/after wording evaluation. State the subset sizes and that 21/40 test inputs contain added facts. Evidence: `benchmark/private-gold.jsonl`, `benchmark/public-input.jsonl`, and `experiments/metrics/main-test/S7_bundle.per-question.jsonl` under the same root.

3. **Line 210: identify the historical headnote run.** Current, v1-backup and archived `rules.csv` each have 1,065 headnote rows. A pre-filter historical count may differ, but no raw run supporting 3,521 was found. This is ambiguous provenance, not a proved false historical count. Evidence: `scripts/case-law-information-extraction/output/rules.csv`, its `v1-backup/rules.csv`, and `archive/data/case laws/rules.csv`.

4. **Line 401: attach held-out extraction artifacts.** The 74/100 acceptance, 58.1% usability and pre-registered 90% threshold lack matching split, gate, judge and preregistration artifacts in the consulted scope. Similar-case retrieval metrics are separate 20-query development runs. 58.1% is consistent with 43/74, but that numerator is unverified.

5. **Lines 232, 254, 269, 331-346 and 351: attach raw platform artifacts.** Rule-pack counts, test outcomes, coverage, defects and safety-rule traces lack the corresponding dated machine-readable sources in this audit package. They are not proved wrong. The backend arithmetic does reconcile: 3,906 + 10 + 1 + 5 = 3,922. The three consultations at line 89 also lack underlying records in this scope.

6. **Line 361: define MRR and Act@10.** MRR uses the first indispensable section; Act@10 requires coverage of all gold Acts and credits a retrieved amendment to its principal. Also identify the matter-macro averaging used by the latency numbers at line 356.

## Confirmed key matches

- Table 4 matches in all 35 cells; raw-ranking recomputation finds no discrepancies in R@20, C@10/20, MRR or Act@10.
- Corpus: 52 principal Acts, 60 amending Acts, 4,557 sections, 17,854 provision nodes and 6,346 edges.
- Benchmark: 50 questions in 40 matters; 84 distinct indispensable section IDs. Test: 40 questions in 32 matters, with no development/test matter overlap.
- All leading C@20 pairwise intervals include zero. S7 minus hybrid is -0.03125, interval [-0.15625, 0.078125].
- No main system completes any of the 20 questions needing at least four indispensable sections.
- S7 config enables its cross-encoder; Fig. 9 final rerank matches the main system, while A9 is a separate no-rerank ablation.
- The reported metadata has 3,703 rows and the unreported-court manifest has 5,474 rows. Real-provider OCR field accuracy remains unscored.

## Full claim index

The JSON contains exact source text, values, evidence paths, corrections, recomputations and all inspected input hashes.

| ID | Line | Claim | Status |
| --- | --- | --- | --- |
| 1 | 185 | Principal enactments | exact_match |
| 2 | 185 | Amending Acts | exact_match |
| 3 | 89 | All enactments | exact_match |
| 4 | 185 | Sections | exact_match |
| 5 | 185 | Subsection provision nodes | exact_match |
| 6 | 185 | Typed edges | exact_match |
| 7 | 185 | Examination papers | exact_match |
| 8 | 185 | Atomic questions | exact_match |
| 9 | 185 | Benchmark questions | exact_match |
| 10 | 185 | Benchmark matters | exact_match |
| 11 | 185 | Distinct indispensable sections | exact_match |
| 12 | 361 | Test questions | exact_match |
| 13 | 361 | Test matters | exact_match |
| 14 | 361 | Bootstrap resamples | exact_match |
| 15 | 196 | Main retrievers | exact_match |
| 16 | 361 | 95 percent matter bootstrap intervals | exact_match |
| 17 | 361 | Metric definitions and matter averaging | exact_match |
| 18 | 372 | S1_bm25 recall@20 | rounding_ok |
| 19 | 372 | S1_bm25 complete@10 | exact_match |
| 20 | 372 | S1_bm25 complete@20 | rounding_ok |
| 21 | 372 | S1_bm25 mrr | rounding_ok |
| 22 | 372 | S1_bm25 act_acc@10 | rounding_ok |
| 23 | 373 | S2_bm25f recall@20 | rounding_ok |
| 24 | 373 | S2_bm25f complete@10 | exact_match |
| 25 | 373 | S2_bm25f complete@20 | rounding_ok |
| 26 | 373 | S2_bm25f mrr | rounding_ok |
| 27 | 373 | S2_bm25f act_acc@10 | rounding_ok |
| 28 | 374 | S3_dense recall@20 | rounding_ok |
| 29 | 374 | S3_dense complete@10 | exact_match |
| 30 | 374 | S3_dense complete@20 | rounding_ok |
| 31 | 374 | S3_dense mrr | rounding_ok |
| 32 | 374 | S3_dense act_acc@10 | rounding_ok |
| 33 | 375 | S4_hybrid_rrf recall@20 | rounding_ok |
| 34 | 375 | S4_hybrid_rrf complete@10 | rounding_ok |
| 35 | 375 | S4_hybrid_rrf complete@20 | rounding_ok |
| 36 | 375 | S4_hybrid_rrf mrr | rounding_ok |
| 37 | 375 | S4_hybrid_rrf act_acc@10 | exact_match |
| 38 | 376 | S5_hybrid_rerank recall@20 | rounding_ok |
| 39 | 376 | S5_hybrid_rerank complete@10 | exact_match |
| 40 | 376 | S5_hybrid_rerank complete@20 | rounding_ok |
| 41 | 376 | S5_hybrid_rerank mrr | rounding_ok |
| 42 | 376 | S5_hybrid_rerank act_acc@10 | rounding_ok |
| 43 | 377 | S6_hier recall@20 | rounding_ok |
| 44 | 377 | S6_hier complete@10 | rounding_ok |
| 45 | 377 | S6_hier complete@20 | exact_match |
| 46 | 377 | S6_hier mrr | rounding_ok |
| 47 | 377 | S6_hier act_acc@10 | rounding_ok |
| 48 | 378 | S7_bundle recall@20 | rounding_ok |
| 49 | 378 | S7_bundle complete@10 | rounding_ok |
| 50 | 378 | S7_bundle complete@20 | rounding_ok |
| 51 | 378 | S7_bundle mrr | rounding_ok |
| 52 | 378 | S7_bundle act_acc@10 | rounding_ok |
| 53 | 73 | Leading C20 values | rounding_ok |
| 54 | 389 | Leading pairwise intervals include zero | exact_match |
| 55 | 389 | Structure-aware minus hybrid C20 interval | rounding_ok |
| 56 | 389 | Highest observed main-system metrics | exact_match |
| 57 | 389 | Cross-encoder MRR decline | rounding_ok |
| 58 | 389 | No completions among twenty questions needing at least four sections | exact_match |
| 59 | 389 | Temporal filter removes measured violations | exact_match |
| 60 | 356 | S1_bm25 latency ms | rounding_ok |
| 61 | 356 | S4_hybrid_rrf latency ms | rounding_ok |
| 62 | 356 | S7_bundle latency ms | rounding_ok |
| 63 | 356 | S5_hybrid_rerank latency ms | rounding_ok |
| 64 | 226 | CPU execution environment | exact_match |
| 65 | 226 | Frozen input hashes | exact_match |
| 66 | 283 | S7 final rerank | exact_match |
| 67 | 398 | Missed-section denominator and reachability | ambiguous_mapping |
| 68 | 398 | Enriched versus original comparison | ambiguous_mapping |
| 69 | 210 | Reported-judgment metadata rows | exact_match |
| 70 | 268 | Unreported court-document rows | exact_match |
| 71 | 210 | Historical headnote recoveries | ambiguous_mapping |
| 72 | 401 | Held-out accepted cases | missing_evidence |
| 73 | 401 | Fully usable accepted rules percent | missing_evidence |
| 74 | 401 | Pre-registered usability threshold percent | missing_evidence |
| 75 | 401 | OCR field accuracy unscored | exact_match |
| 76 | 213 | Observed Sinhala and Tamil OCR characters | exact_match |
| 77 | 185 | Pending lawyer validation | exact_match |
| 78 | 89 | Legal consultations | missing_evidence |
| 79 | 232 | Transaction families | missing_evidence |
| 80 | 232 | Matter subtypes | missing_evidence |
| 81 | 232 | Checklist requirements | missing_evidence |
| 82 | 232 | Deterministic checks | missing_evidence |
| 83 | 232 | Document classes | missing_evidence |
| 84 | 232 | Form templates | missing_evidence |
| 85 | 254 | Governed sources | missing_evidence |
| 86 | 269 | Rule-pack version | missing_evidence |
| 87 | 331 | Backend collected tests | missing_evidence |
| 88 | 342 | Backend passed tests | missing_evidence |
| 89 | 342 | Backend failures | missing_evidence |
| 90 | 342 | Expected failures | missing_evidence |
| 91 | 342 | Skipped tests | missing_evidence |
| 92 | 342 | Excluded live tests | missing_evidence |
| 93 | 343 | Frontend passed tests | missing_evidence |
| 94 | 344 | Browser refusal tests | missing_evidence |
| 95 | 344 | Browser refusal journey | missing_evidence |
| 96 | 331 | Separate browser suite | missing_evidence |
| 97 | 343 | Logic coverage percent | missing_evidence |
| 98 | 343 | Whole frontend coverage percent | missing_evidence |
| 99 | 345 | Backend line coverage percent | missing_evidence |
| 100 | 345 | Backend branch coverage percent | missing_evidence |
| 101 | 345 | Branch target percent | missing_evidence |
| 102 | 346 | Fixed defects | missing_evidence |
| 103 | 346 | Critical defects | missing_evidence |
| 104 | 346 | PostgreSQL-only defects | missing_evidence |
| 105 | 351 | Safety rules with passing tests | missing_evidence |
| 106 | 331 | Backend outcome arithmetic | exact_match |
| 107 | 361 | MRR and Act10 definitions | ambiguous_mapping |

## Limits

No private raw documents, executor-written Markdown summaries or prior review results were used as evidence. Figure images, external acceptance/bibliography and platform implementation were outside this numeric audit. Missing-evidence findings do not establish false counts. HTML rendering was disabled.
