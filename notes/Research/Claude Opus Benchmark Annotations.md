# Claude Opus Benchmark Annotations

The statutory QA annotation work is still in `data/evaluvation/statutory-qa-v1/annotations/`. The repository contains 92 matter folders with research maps and 65 independent verification reports. The run records identify Claude Opus 5 as the model for both roles. The method assigns one researcher per matter and a separate verifier to matters with statute-only questions. The saved artifacts do not establish how many agents ran at once. [Benchmark README](file:///D:/projects/Draftly-Project/draftly-research/data/evaluvation/statutory-qa-v1/README.md)

## How Opus judged relevance

The unit was a statutory provision for a particular exam question. The researcher read the scenario, checked the full section in the frozen corpus, followed definitions, exceptions and cross-references, and checked which wording applied at the exam date. Each retained provision carried a verbatim excerpt and a `why_relevant` explanation. The verifier checked that reasoning independently and could flag mistakes, change roles or record a missing provision. [Researcher prompt](file:///D:/projects/Draftly-Project/draftly-research/scripts/statutory-qa/prompts/researcher.md), [Verifier prompt](file:///D:/projects/Draftly-Project/draftly-research/scripts/statutory-qa/prompts/verifier.md)

| Role | Decision rule | Ranking gain |
| --- | --- | --- |
| `indispensable` | Removing it would leave a required claim unsupported, drop a necessary condition, break the reasoning chain or potentially change the conclusion. A definition or exception can qualify. | 2 |
| `supporting` | It helps explain or support the answer, and the required reasoning still holds if it is removed. | 1 |
| `background` | It supplies context only. Sections outside the indispensable and supporting sets also receive zero gain, including sections that were never annotated for that question. | 0 |

These gains apply to nDCG@10. Complete recall counts whether retrieval found every indispensable section. Verification status is separate from relevance. `partially_verified`, for example, can mean the quotation is accurate and the role, legal interpretation or date still needs correction. [Scoring code](file:///D:/projects/Draftly-Project/draftly-research/scripts/statutory-qa/evaluate.py)

## A saved example

In matter `M001`, the verifier kept `15-1876/s23` as supporting because it supplied ordering context. It marked `15-1876/s21` partially verified because the section concerns the domicile of the deceased and the draft extended the rule to an heir. It also added `15-1876/s29` as an indispensable provision after finding that section 27 did not cover one of the estates as the draft assumed. These are the agents' recorded decisions, and the annotation snapshot remains provisional. [M001 legal map](file:///D:/projects/Draftly-Project/draftly-research/data/evaluvation/statutory-qa-v1/annotations/matters/M001/legal-map.json), [M001 research notes](file:///D:/projects/Draftly-Project/draftly-research/data/evaluvation/statutory-qa-v1/annotations/matters/M001/research-notes.md), [M001 verifier report](file:///D:/projects/Draftly-Project/draftly-research/data/evaluvation/statutory-qa-v1/annotations/matters/M001/verification-report.json)

## Open the annotations

- For one question, find its matter ID in the proposed gold file. Open `annotations/matters/<matter-id>/legal-map.json` and find its question entry. Match the IDs in `indispensable_provision_ids`, `supporting_provision_ids` and `background_provision_ids` to the provision records. Read `why_relevant` and the matching decision in `verification-report.json`, where present. [Proposed gold](file:///D:/projects/Draftly-Project/draftly-research/qa/data/qa/proposed-gold.jsonl), [All matter folders](file:///D:/projects/Draftly-Project/draftly-research/data/evaluvation/statutory-qa-v1/annotations/matters)
- For a spreadsheet view, the main workbook's **Provisions** sheet has the agent label, its rationale and the verifier note in separate columns. The disagreements file collects points sent for lawyer adjudication. [Lawyer review workbook](file:///D:/projects/Draftly-Project/draftly-research/data/evaluvation/statutory-qa-v1/review/lawyer-workbook/statutory-qa-v1-lawyer-review.xlsx), [Annotation disagreements](file:///D:/projects/Draftly-Project/draftly-research/data/evaluvation/statutory-qa-v1/audits/annotation-disagreements.jsonl)

## Why the benchmark kept 50 of 144

All 144 Tier A questions have a `legal_map.gold_answer_draft` with issue, rule, application and conclusion fields. Some drafts give a partial or conditional answer and explain which evidence is missing. The 65 verifier reports contain decisions on 103 distinct questions. [All 144 drafts](file:///D:/projects/Draftly-Project/draftly-research/qa/data/qa/proposed-gold.jsonl)

| Final annotation status | Questions | What the status means |
| --- | ---: | --- |
| `proposed_gold` | 50 | Eligible for the main benchmark. |
| `needs_legal_review` | 27 | The verifier flagged an issue for review. Of these, 23 met the provision checks for the extended benchmark, which contains 73 questions. |
| `blocked_missing_authority` | 33 | The corpus lacked a necessary Act, schedule, Gazette order, or usable source passage. |
| `blocked_temporal_uncertainty` | 2 | The applicable legal text at the exam date could not be established. |
| `blocked_scenario_ambiguity` | 1 | The scenario lacked a fact needed to settle the answer. |
| `reserved` | 31 | The question needed non-statutory authority or its authority requirement remained unclear. |

The build admits a question to the main set if the legal map passes validation, the status is `proposed_gold`, the question is `statute_only`, the matter has a completed verification pass, and every indispensable provision is `verified` or `partially_verified`. The 50 approval forms in this snapshot are pending. The funnel also counts 38 questions by authority type (36 mixed and two unclear). That count spans several status rows above. [Selection code](file:///D:/projects/Draftly-Project/draftly-research/scripts/statutory-qa/build_gold.py), [Per-question exclusion reasons](file:///D:/projects/Draftly-Project/draftly-research/data/evaluvation/statutory-qa-v1/audits/gold-funnel.json)

To read any of the existing answers, look up its `benchmark_question_id` in the all-drafts file and read `gold_answer_draft` alongside `research_status` and `block_reason`. To finish the incomplete answers, use that blocker to identify the missing source or historical edition, the case law or common law to research, or the fact to clarify. Any remaining ambiguity can be recorded as a conditional answer for lawyer review. [Extended set](file:///D:/projects/Draftly-Project/draftly-research/data/evaluvation/statutory-qa-v1/benchmark/private-gold-extended.jsonl)

## Relevance labels for case law

The similar-case benchmark used Haiku to grade each query's returned set of judgments. A hit needed to address the legal doctrine in the query. A set with one on-topic case and several loosely related hits could be `partially_relevant`. For `scr-13`, one judgment addressed the notary's territorial authority and the others concerned wills. For `scr-03`, the results were `irrelevant` because the excerpts shared terms such as "Divisional Secretary" and failed to address the mortgage approval issue. [Grading report](file:///D:/projects/Draftly-Project/draftly-research/scripts/similar-case-retrieval/RESULTS.md), [scr-13 excerpts](file:///D:/projects/Draftly-Project/draftly-research/scripts/similar-case-retrieval/grading/scr-13.json), [scr-03 excerpts](file:///D:/projects/Draftly-Project/draftly-research/scripts/similar-case-retrieval/grading/scr-03.json)

The CommonLII corpus also has a conveyancing gate that decides whether a judgment is in scope. It scores legal terms in the catchwords and body, plus signals such as proceeding type. The starting bands are `required` at 8 or above, `review` at 3 to 7, and `not-required` below 3. Decisive matches, weak evidence and borderline parser damage can change the verdict. These labels come from the scorer. [Gate overview](file:///D:/projects/Draftly-Project/draftly-research/scripts/classify-figures/README.md), [Gate code](file:///D:/projects/Draftly-Project/draftly-research/scripts/classify_commonlii_convayancing_improved.py)
