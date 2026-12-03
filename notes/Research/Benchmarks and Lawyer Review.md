# Benchmarks and Lawyer Review

The evaluation folders answer several different questions. The early demo harness references `evaluation/retrieval-gold.csv`, a file removed from git in `79f680c0`. The paper's provisional references live under `data/evaluvation/statutory-qa-v1/`. The spelling `evaluvation` is part of the directory name.

## Evaluation tracks

| Track | What it measures | Where to look |
| --- | --- | --- |
| Demo retrieval and exam questions | Development retrieval results, answer coverage and robustness | `evaluation/runs/`, `src/questions.md`, `src/draftly/retrieval/qa_evaluation.py` |
| Case-to-statute LSR | Recover a masked pinpoint citation from judgment context | `scripts/legal-statute-retrieval/README.md`, `evaluation/runs/statute-retrieval-lsr-v1/metrics.json` |
| Similar-case search | Development hit rate and LLM-graded appropriateness | `scripts/similar-case-retrieval/RESULTS.md` |
| Legal QA pilot | Pilot sourcing, verification and lawyer packets for legal QA | `scripts/legal-qa-pipeline/`, `data/evaluvation/legal-qa-v1/` |
| Statutory QA paper benchmark | Retrieve all indispensable statutory sections from a scenario | `scripts/statutory-qa/`, `data/evaluvation/statutory-qa-v1/README.md` |
| OCR benchmark | Transcription, extraction and evidence provenance at page and field level | [[OCR and Document Processing]] |

## Paper benchmark construction

The team processed Law College past papers into 667 atomic questions, keeping shared facts with each scenario. The benchmark README records 210 candidates, 18 quarantined for background boundaries and 66 set aside for manual review. Agents researched the remaining 144 questions across 92 matters. The main benchmark has 50 questions from 40 matters, with 10 questions from 8 matters for development and 40 questions from 32 matters for testing. The split groups questions by matter.

The reference labels mark provisions as indispensable or supporting and retain verbatim evidence. Separate review material covers questions requiring case law or common law and questions blocked by missing authority, temporal uncertainty or ambiguity. The extended set has 73 questions across 61 matters.

[[Claude Opus Benchmark Annotations]] records the relevance rubric and links to the prompts, matter files and verifier decisions.

## Lawyer review

The benchmark README records zero lawyer-approved questions. The annotation exporter generated workbooks for question decisions, provision decisions, answer claims and omitted provisions. Lawyer-entry fields start blank. The paper describes planned validation by three attorneys. See `data/evaluvation/statutory-qa-v1/review/lawyer-workbook/` and `scripts/statutory-qa/export_lawyer_workbook.py`.

The result tables measure retrieval against the provisional references. See [[Experiments and Results]] for the numbers and [[Open Work and Evidence Limits]] for review and coverage gaps.
