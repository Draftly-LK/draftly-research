# Open Work and Evidence Limits

This is a checkpoint for reading the code and results. Each item describes a gap visible in the corresponding repo snapshot.

| Area | Pending work or constraint | Evidence and context |
| --- | --- | --- |
| Statutory benchmark | Obtain the three planned attorney assessments, reconcile disputed or omitted provisions, and reevaluate the main systems against approved references. | `final-submission/research-paper/neurips_2026.tex`, [[Benchmarks and Lawyer Review]] |
| Runtime section coverage | The root README records a Civil Procedure Code discrepancy of 103 parsed retrieval sections versus 801 in the generated structural index. Recheck coverage for the particular index being built. | `README.md`, `src/draftly/retrieval/section_parser.py`, [[Statute Corpus]] |
| Historical applicability | Amendment metadata captures intervals, often at year granularity. Earlier wording and commencement details remain incomplete. The root README reports 397 links with a later amendment in its headnote alignment snapshot. | `data/legal-sources/README.md`, `data/processed/temporal-alignment-report.md`, [[Statute Corpus]] |
| Missing source text | Index-only statutes have headings and section structure. The paper benchmark also documents unavailable authorities, including some Gazette material. | `README.md`, `data/evaluvation/statutory-qa-v1/README.md` |
| Case extraction and linking | Linking coverage depends on finding locatable citations in the rules. Extraction yield, grounding and index resolution each measure a different stage. Human legal checks are still needed. | `scripts/case-law-statute-linking/COVERAGE-AND-ISSUES.md`, [[Case Law]] |
| Similar-case evaluation | The 20-query comparison uses model judgments for appropriateness. A human-graded relevance set remains a gap in that report. | `scripts/similar-case-retrieval/RESULTS.md` |
| Retrieval research | The tested bundle expansion did not demonstrate a complete-recall gain. The paper calls for testing richer legal relations, better reranking and broader benchmark coverage. | `final-submission/research-paper/neurips_2026.tex`, [[Experiments and Results]] |
| OCR evidence | Field scores rely on the labelled subset documented in the benchmark. Measure broader field coverage before generalizing. | `ocr-benchmark/README.md`, [[OCR and Document Processing]] |
| Product deployment | The September platform snapshot records stubbed hosted extraction, synthetic-only operation and a legal approval gate for registration-ready form output. Later platform status needs a fresh platform snapshot. | `final-submission/current-platform-system.md`, [[Product and Project Planning]] |
| Poster and local artifacts | The November handoff records editable PowerPoint rendering as unverified. The poster, post-commit film polish and some submission exports are local to the working tree. | `.agents/context/CONTEXT.md`, [[Papers and Deliverables]] |

Repository practice treats generated legal outputs as `unverified` pending lawyer sign-off. Handle private documents under the rules in `AGENTS.md`.
