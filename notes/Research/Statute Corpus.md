# Statute Corpus

The team used a proposed conveyancing curriculum to decide which statutes to collect and how to group them. It recorded source provenance, normalized the text, and turned consolidated legislation and amending Acts into section-level data for lookup, retrieval and evaluation.

## What we built

| Stage | Where to look |
| --- | --- |
| Source PDFs, jurisdiction-specific materials, registries and source packages | `data/legal-sources/` |
| Consolidated and amending text parsing | `scripts/parse_consolidated_pdf.py`, `scripts/parse_amendment_pdf.py`, `scripts/parse_lankalaw_html.py` |
| Canonical trees and finalized packages | `scripts/build_canonical_statutes.py`, `scripts/build_canonical_amendments.py`, `scripts/finalize_statute.py`, `data/legal-sources/library/finalized/` |
| Section structure and source cross-checks | `scripts/build_section_index.py`, `scripts/lawlanka-section-index/` |
| Amendment actions and dated intervals | `scripts/build_actions.py`, `scripts/build_section_versions.py` |
| Normalized Markdown and routing tables | `scripts/build_processed_store.py`, `data/processed/README.md` |
| Human browsing and CSV export | `apps/statute-browser/`, documented in `data/legal-sources/README.md` |

## Three different counts

| Snapshot | What the count measures |
| --- | --- |
| Root README's demo corpus | 57 statutes and 18 amendments converted to Markdown for the statutes-only demo |
| Root README's structural inventory | 66 indexed statutes and 5,770 sections, with 22 statutes held as section-index-only records |
| Paper's frozen corpus | 52 principal enactments, 60 amending Acts, 4,557 retrieval sections, 17,854 provision nodes and 6,346 typed edges |

These describe different artifacts and inclusion rules. See `README.md`, `data/processed/README.md`, and `final-submission/research-paper/paper-numbers.tex` for their source figures. The frozen corpus is under `qa/data/corpus/`.

The structural workflow records provenance per entry and can exclude subscription sources or all republishers. The browser shows recorded amendment boundaries. The documented history largely has current wording, and most amendment actions in that snapshot have an unknown operation. See [[Open Work and Evidence Limits]] for what that means when reading historical citations.

Related notes: [[Retrieval System]], [[Benchmarks and Lawyer Review]], [[Case Law]].
