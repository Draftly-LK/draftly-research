# Repository Map

Directories are grouped by the work they contain. `git ls-files <directory>` lists tracked contents. The notes point to source files and summaries so the vault stays small enough to browse. `final-submission/README.md` is the entry point for report, presentation, paper, posters and film.

## Code and data

| Directory | Contents and where to start |
| --- | --- |
| `src/` | Statute and case retrieval packages, parser helpers and sample exam questions. [[Retrieval System]] |
| `apps/` | Streamlit statute browser and statute Q&A demo. [[Running the Research Code]] |
| `scripts/` | Source acquisition, canonicalization, corpus builds, case extraction and linking, benchmark pipelines, dataset release and figures. See [[Statute Corpus]], [[Case Law]] and [[Benchmarks and Lawyer Review]]. |
| `tests/` | Tests for retrieval and API contracts, packages, datasets, OCR preprocessing, experiments and model tooling. See [[Running the Research Code]]. |
| `data/legal-sources/` | Legal source library, registries and finalized statute packages. [[Statute Corpus]] |
| `data/processed/` | Rebuildable normalized text, document and case manifests, topics, candidate links, amendment actions and section versions. [[Statute Corpus]] |
| `data/commonlii/`, `data/supremecourt.lk/` | Source-specific case-law datasets. [[Case Law]] |
| `data/evaluvation/` | Past-paper processing, legal QA pilot, frozen statutory QA benchmark and experiment artifacts. [[Benchmarks and Lawyer Review]] |
| `data/matters/`, `data/raw/` | Matter-related data and the private raw-data location designated by `AGENTS.md`. The vault describes the work at aggregate level. |
| `archive/` | Historical data and legacy extractors. See `archive/data/` and `archive/extractors/` when tracing an older workflow. |
| `LLMs/` | Shared NVIDIA client and model catalogue. See `LLMs/nvidia.py` and `tests/test_nvidia_manager.py`. |

## Research and delivery

| Directory | Contents and where to start |
| --- | --- |
| `notebooks/` | Corpus EDA, data-processing steps, BM25 baseline, rule recovery and court extraction. [[Case Law]] |
| `evaluation/` | Retrieval harness inputs and run outputs, including LSR and similar-case variants. [[Benchmarks and Lawyer Review]] |
| `experiments/` | HiREC, KoBLEX and LawChain-inspired Draftly prototypes. [[Experiments and Results]] |
| `paper-implementations/`, `papers/` | External reference implementations and literature organized by topic. [[Experiments and Results]] |
| `ocr-benchmark/` | OCR cases, scoring code, comparison runs and reports. [[OCR and Document Processing]] |
| `final-submission/research-paper/` | Workshop manuscript, bibliography, result tables, diagrams and release plan. [[Papers and Deliverables]] |
| `final-submission/` | Project report, academic presentation, contribution records, figures and local showcase poster. [[Papers and Deliverables]] |
| `final-submission/project-video/` | Remotion film source, scripts, assets and local exports. [[Papers and Deliverables]] |
| `final-submission/neurips-poster-presentation/` | Local workshop poster layouts, exports, references and review materials. [[Papers and Deliverables]] |
| `docs/`, `proj-docs/` | Research notes, software requirements, architecture, feasibility, schedules and presentation planning. [[Product and Project Planning]] |
| `assets/`, `progress-figures/` | Shared assets and rendered corpus and retrieval progress figures. See `scripts/build_progress_figures.py`. |

## Local tooling and root files

| Path | Purpose |
| --- | --- |
| `.agents/`, `.claude/`, `.aris/` | Assistant instructions, skills, context handoff and local ARIS checkout or tooling. Start with `AGENTS.md` and `.agents/skills/README.md`. |
| `third_party/` | Local external tooling checkout. See `docs/paperbanana-local.md` for PaperBanana. |
| `.git/`, `.venv/`, `.pytest_cache/`, `__pycache__/`, `.playwright-mcp/`, `tmp/` | Git metadata, Python environment, runtime caches, browser captures and working outputs. |
| `README.md`, `statue-plans.md`, `progress.md` | Project overview, statute structure plan and locally available progress notes. |
| `pyproject.toml`, `uv.lock`, `.python-version` | Python package, dependencies and environment setup. |
| `main.py`, `lksc-2000-test.json` | Python greeting stub and court data sample. The search CLIs are under `src/draftly/`. |
| `notes/` | This vault. Begin at [[Start Here]]. |
