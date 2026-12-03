# Proposed Gold Annotations Analysis

An analysis of `qa/data/qa/proposed-gold.jsonl`, the merged per-question output of the research and verification agents for the statutory QA benchmark. The file is 2.4 MB, 144 lines, one JSON record per Tier A question. It is the upstream source for the released benchmark: `benchmark/private-gold.jsonl` is exactly its 50 `proposed_gold` rows, and `benchmark/private-gold-extended.jsonl` adds 23 `needs_legal_review` rows. Question IDs, matter IDs and `paper_no` match across all four files with no orphans in either direction.

See [[Benchmarks and Lawyer Review]] for the surrounding evaluation tracks and [[Claude Opus Benchmark Annotations]] for the rubric the agents applied.

## What one record contains

Each line carries twelve top-level keys and a full `legal_map`. The map always has sixteen populated fields, so the schema is applied uniformly across all 144 questions with no partial records.

| Field | Meaning |
| --- | --- |
| `benchmark_question_id`, `benchmark_matter_id`, `atomic_id` | Question, shared-scenario matter and past-paper atom. No duplicate IDs in the file |
| `paper_no`, `exam_session`, `matter_reference_date` | Source paper, exam sitting and the date the law is assessed at |
| `candidate_action` | `keep` or `enrich`, decided upstream in the candidate pool |
| `authority_requirement` | `statute_only`, `mixed_statute_and_case` or `unclear` |
| `research_status` | The six-way outcome described below |
| `block_reason` | Free-prose explanation, present on all 94 non-gold rows and one gold row |
| `verified_pass` | Whether the matter had a completed independent verification pass |
| `legal_map` | Issues, provision roles, hop count, typed edges, enrichment, four-part gold answer and claims |

The `legal_map.gold_answer_draft` is never empty: all 144 questions have an issue/rule/application/conclusion draft, averaging 4,181 characters of JSON and ranging from 2,490 to 8,963. That is why blocked questions still read as usable material rather than empty slots.

## Annotation outcomes

| `research_status`              | Questions | Share | What it means                                                          |
| ------------------------------ | --------: | ----: | ---------------------------------------------------------------------- |
| `proposed_gold`                |        50 | 34.7% | Eligible for the main benchmark                                        |
| `blocked_missing_authority`    |        33 | 22.9% | Corpus lacks a needed Act, schedule, Gazette order or readable passage |
| `reserved`                     |        31 | 21.5% | Needs case law or Roman-Dutch law, or authority type is unclear        |
| `needs_legal_review`           |        27 | 18.8% | Question verified but a point is held for a lawyer                     |
| `blocked_temporal_uncertainty` |         2 |  1.4% | Applicable text at the exam date could not be fixed                    |
| `blocked_scenario_ambiguity`   |         1 |  0.7% | Scenario omits a fact the answer needs                                 |

The 144 questions cover 92 matters, and 37 matters hold more than one question, which is why the split is by matter rather than by question. Authority type splits 106 `statute_only`, 36 `mixed_statute_and_case` and 2 `unclear`. Candidate action splits 84 `keep` and 60 `enrich`, so 41.7% of the benchmark corpus only reaches a clean answer after the researcher adds facts to the scenario.

Verification is not applied to every matter: 103 of 144 questions carry `verified_pass=true` and 41 carry `false`, and every `false` sits in `reserved` or a `blocked_` status. All 50 gold questions and all 27 `needs_legal_review` questions are verified.

## Shape of the gold set

The 50 gold questions come from 40 matters across 15 of the 16 papers, spanning April 2018 to April 2026. They are all `statute_only` and all `verified_pass=true`, which is exactly what `build_gold.py` enforces.

- **Provision roles.** 651 indispensable, 717 supporting and 217 background assertions in total, averaging 4.5, 5.0 and 1.5 per question. Sixteen questions across all 144 records have no indispensable provision recorded, and every one of them sits outside the gold set.
- **Reasoning depth.** Hop counts of 1 (1), 2 (10), 3 (22), 4 (15) and 5 (2), mean 3.14. Gold questions are deeper than every excluded class, which averages 2.3 to 2.9 hops.
- **Sections.** 195 indispensable section assignments across the 50 questions, drawn from 84 unique sections, because neighbouring questions in a matter share provisions. Per question: 1 section (3), 2 (16), 3 (7), 4 (8), 6 (10), 7 (4), 8 (1), 11 (1).
- **Statutes.** 23 enactments carry at least one indispensable section. Most questions turn on one Act (33 questions), ten need two, four need three and one needs eight. The dominant loads are the Matrimonial Rights and Inheritance Ordinance (11 sections, 12 questions), the Notaries Ordinance (9 sections, 19 questions), the Registration of Title Act (9 sections, 3 questions), the Registration of Documents Ordinance (7 sections, 9 questions) and the Land (Restrictions on Alienation) Act (6 sections, 4 questions). The Prevention of Frauds Ordinance appears in 9 questions but only through 2 indispensable sections, because it usually supplies the formal requirement rather than the rule.
- **Enrichment.** It is a clean 25/25 split: every `enrich` question has `enrichment.applied=true` and every `keep` question has it false, with 127 added facts across the enriched half.
- **Claims and edges.** The 50 gold questions carry 684 answer claims, 13.7 per question and ranging from 7 to 32, plus 448 typed reasoning edges, of which 141 are `qualifies`, 92 `jointly_required` and 71 `procedurally_requires`.

The dev/test split at seed 13 gives 8 matters and 10 questions for development, 32 matters and 40 for test. The stored `gold_sha256` in both ID files is a hash of `private-gold.jsonl` with LF line endings; the file on disk is CRLF, so a byte-level check fails unless newlines are normalised. That is a line-ending artefact, not a stale hash.

## Why the other 94 were excluded

`block_reason` runs 246 to 1,321 characters, averaging 745, and the themes are uneven.

| Theme | Questions | Example |
| --- | ---: | --- |
| Needs Roman-Dutch or judicial authority (life interests, usufruct, fideicommissum, mandate) | 31 | `M001-Q01`, `M011-Q01`, `M040-Q01` |
| Stamp duty rate fixed by a Gazette Order absent from the corpus | 19 | `M003-Q01`, `M024-Q02`, `M042-Q02` |
| Missing schedule or subsection text | 9 | `M004-Q01`, `M069-Q03` |
| Conveyancing practice, arithmetic or drafting rather than statute | 10 | `M017-Q02`, `M017-Q03`, `M042-Q01` |
| Enactment entirely outside the corpus (coastal zone, Partition Law) | 4 | `M002-Q02`, `M023-Q01` |
| Scenario gap or other | 4 | `M009-Q01`, `M038-Q01` |

Two facts stand out. First, the single largest blocker is not missing law but the boundary of the corpus itself: Roman-Dutch common law, which the Matrimonial Rights and Inheritance Ordinance imports through section 36 whenever it is silent. Every pedigree-of-title question in the set hits it. Second, stamp duty accounts for roughly a fifth of all exclusions and a quarter of the `blocked_missing_authority` class, always for the same reason: the charging Act exists in the corpus, the rate Order does not. `M009-Q01` is a different kind of defect worth noting, since the numeral in Registration of Title Act section 45(1)(a) is missing from the source edition itself, so the text is damaged rather than the law absent.

The 27 `needs_legal_review` questions are verified but contested on drafting rather than substance. The recurring objections are an inaccurate claim or citation in the gold prose, a repealed rule cited by its old number after the 2022 Notaries amendments, and steps that rest on conveyancing practice with no statutory anchor. Twenty-three of the 27 qualify for the extended benchmark because their indispensable provisions still verify.

## Caveats worth carrying forward

Two points are not visible from the status counts and matter for anyone using this file as ground truth.

- **Claim-level hygiene does not match question-level status.** Of the 50 gold questions, 29 still contain at least one non-`verified` claim: 41 disputed and 2 rejected out of 684 claims. The rejected ones are `CL-M001-Q03-011` and `CL-M087-Q01-009`. Gold status is decided on provisions and validation, not on every claim, so an answer can be admitted while a subordinate proposition inside it is marked wrong. All 27 `needs_legal_review` questions carry disputed or rejected claims, and so do 5 `blocked_missing_authority` questions.
- **Six gold questions depend on provisions the verifier added rather than the researcher found.** `M002-Q01`, `M003-Q02`, `M015-Q01`, `M027-Q01`, `M032-Q01` and `M047-Q01` each draw on a `-9xx` provision ID, and 63 role assertions inside the gold set cite one. This is the verification loop working as intended, but it means the reference set is partly the verifier's construction, not only the researcher's.
- **Twenty-six gold questions have at least one `partially_verified` indispensable section**, against 24 that have only `verified` ones. `build_gold.py` accepts both statuses, so partial verification is inside the released benchmark by design.

No question in the file has been approved by a lawyer. `lawyer_validation_status` is `pending` on all 144 records, and `private-gold.jsonl` labels every row `proposed_gold_unverified_by_lawyer`. Every number above describes the agents' own record, not legal ground truth. See [[Open Work and Evidence Limits]] for the approval gate.
