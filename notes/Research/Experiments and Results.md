# Experiments and Results

The workshop paper asks whether statutory structure helps a retriever return **every indispensable provision** for a conveyancing scenario. R@20 measures the fraction of indispensable sections found in the top 20. C@20 gives credit only if the full required set is present. Scores average questions within each matter first.

## Paper test results

The 40 test questions span 32 matters. These rows use provisional labels. See `final-submission/research-paper/tables/main.tex` for all seven reported metrics and `final-submission/research-paper/tables/main-ci.tex` for intervals.

| System | R@20 | C@20 |
| --- | ---: | ---: |
| BM25 | 0.491 | 0.281 |
| Field-weighted BM25 | 0.482 | 0.281 |
| Dense (bge-base) | 0.379 | 0.188 |
| BM25F + dense (RRF) | 0.546 | 0.344 |
| Hybrid + cross-encoder | 0.413 | 0.234 |
| Hierarchical Act-to-section | 0.496 | 0.375 |
| Hierarchical + bundle expansion | 0.480 | 0.312 |

The paired C@20 difference between bundle expansion and hybrid fusion was −0.031 with a 95% bootstrap interval of [−0.156, +0.078]. The comparison did not establish a gain from bundle expansion. All systems scored zero complete retrieval on the 20 test questions requiring at least four sections. Only two of the 114 indispensable sections missed by the bundle system were one typed edge away from a retrieved seed. See `final-submission/research-paper/neurips_2026.tex` and `final-submission/research-paper/paper-numbers.tex`.

## Other experiments

| Experiment | What was built or measured | Where to look |
| --- | --- | --- |
| HiREC-inspired | Act selection and section-level curation over an expanding statutory corpus, with smoke and past-paper runs | `experiments/HiREC-inspired-retrieval/README.md` |
| KoBLEX-inspired | Local BM25 baseline and a multi-hop generation and retrieval smoke pipeline | `experiments/koblex-inspired-retrieval/runs/` |
| LawChain-inspired | From-scratch implementation and tests. Its README records that the full end-to-end run was pending | `experiments/lawchain-inspired-retrival/README.md` |
| Masked citation retrieval | On 462 grounded links, recall@5 was 0.206 overall, 0.220 for `applicable` and 0.152 for `superseded-since-judgment` | `scripts/legal-statute-retrieval/README.md` |
| Pre-retrieval query rewriting | Separate research explored rewriting. The implementation spec records a positive point estimate with substantial uncertainty on the full test split | `docs/retrieval/HYBRID_QUERY_REWRITE_IMPLEMENTATION.md` |

`paper-implementations/` holds external KoBLEX and HiREC reference implementations. `papers/` stores literature organized by research area. See [[Benchmarks and Lawyer Review]] for label provenance and [[Papers and Deliverables]] for the reportable artifacts.
