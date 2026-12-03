# Case Law

The team collected and normalized reported CommonLII judgments and unreported Supreme Court and Court of Appeal judgments. Later work extracted candidate rules, resolved statute citations and built a separate similar-case search.

## Where the work lives

| Work | Files |
| --- | --- |
| Acquisition and raw source-specific formats | `data/commonlii/`, `data/supremecourt.lk/`, `scripts/commonlii-scraper/`, `scripts/commonlli-scraper/`, `scripts/harvest_courts_caselaw.py` |
| Normalized case records and body-text citation candidates | `data/processed/cases.jsonl`, `scripts/build_case_citation_links.py` |
| Layout analysis, headnote recovery and court extraction | `notebooks/03_corpus_eda.ipynb`, `notebooks/04_headnote_rule_recovery.ipynb`, `notebooks/05_courts_judgment_extraction.ipynb`, `scripts/case-law-information-extraction/` |
| Grounded links from extracted rules to statutes | `scripts/case-law-statute-linking/COVERAGE-AND-ISSUES.md` |
| Similar-case search and evaluation | `src/draftly/case_retrieval/`, `scripts/similar-case-retrieval/RESULTS.md`, `evaluation/runs/similar-case-retrieval-v8/` |

## What the counts mean

- The normalized corpus is documented as 9,177 judgments, with 3,703 reported and 5,474 unreported. The September linking run scoped itself to 5,121 conveyancing-flagged cases.
- The root README's deterministic reported-headnote snapshot recovered rules from 3,521 of 3,703 judgments. That percentage measures extraction yield.
- The September linking run recorded 3,620 in-scope cases with at least one extracted rule. It produced 762 link rows, including 462 marked `verified` by the pipeline. Those 462 rows covered 369 distinct cases, or 7.2% of the conveyancing scope. `verified` refers to the pipeline's source and index checks. Lawyer approval is a separate step.
- The similar-case report compares eight configurations on 20 exam-derived queries. Its appropriateness reports use LLM grading. The `v8` run returned hits for all 20 and received 12 correct grades under the binary rubric.

Case search has its own index and API route. The statute answer generator draws from statutes and amendments. See [[Retrieval System]] and [[Benchmarks and Lawyer Review]].
