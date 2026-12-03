# Retrieval System

Two Python packages provide the working retrieval code. The statutory engine indexes legislation and can compose citation-checked answers. The similar-case engine builds and queries a separate case index.

## Statute search and Q&A

| Step | Implementation |
| --- | --- |
| Choose eligible documents and recover sections | `src/draftly/retrieval/corpus.py`, `section_parser.py` |
| Create a SQLite FTS5 index and optionally build Gemini embeddings | `src/draftly/retrieval/index.py`, `embeddings.py` |
| Retrieve with lexical BM25 and available dense signals | `src/draftly/retrieval/search.py` |
| Expand with the statute graph and fuse rankings | `src/draftly/retrieval/graph.py`, `search.py` |
| Generate an answer, check its citations and entailment, and retry when needed | `src/draftly/retrieval/answering.py` |
| Expose CLI and API entry points | `src/draftly/retrieval/__main__.py`, `api.py` |

Search can use its lexical channel without a dense cache. The optional embedding build has a coverage contract and fails if it cannot build the required cache. Citation checks constrain generated answers to retrieved evidence. The repository treats outputs as `unverified` pending lawyer review.

## Interfaces

- `apps/statute-retrieval/app.py` is the Q&A demo.
- `apps/statute-browser/app.py` browses the corpus, section structure and amendment histories from local artifacts.
- FastAPI has `/health`, `/topics`, `/sources`, `/search`, `/answer`, `/case-statute-links`, `/case-statute-links/{case_id}` and `/similar-cases`.
- `src/draftly/case_retrieval/` owns the case index behind the separate similar-case path. See [[Case Law]].

## Which design is implemented

The two packages under `src/draftly/` describe the code available in this checkout. `docs/retrieval/HYBRID_QUERY_REWRITE_IMPLEMENTATION.md` is a design for a new pre-retrieval LLM rewrite that cites a separate experiment. The target-pipeline drawings in `final-submission/presentation/target-retrieval-pipeline/` describe a proposed architecture. The paper system comparisons run through benchmark code under `scripts/statutory-qa/`. See [[Experiments and Results]] and [[Running the Research Code]].
