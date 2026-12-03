# Running the Research Code

Run Python commands from the repo root. The package targets Python 3.12 or later and uses `uv`. Exact command flags are in `src/draftly/retrieval/__main__.py` and `src/draftly/case_retrieval/__main__.py`.

## Statute browser and Q&A

```powershell
uv sync
uv run streamlit run apps/statute-browser/app.py
```

The browser reads generated artifacts from disk. For the Q&A demo, build the statute index first. Set `GEMINI_API_KEY` locally for Gemini answers and dense embedding work.

```powershell
uv run python -m draftly.retrieval build
uv run python -m draftly.retrieval search "registration of title"
uv run streamlit run apps/statute-retrieval/app.py
```

Use `uv run python -m draftly.retrieval build --with-embeddings` to request the optional dense cache. CLI question answering uses `uv run python -m draftly.retrieval ask "<question>"`.

## API and case retrieval

```powershell
uv run python -m draftly.retrieval serve
uv run python -m draftly.case_retrieval build
uv run python -m draftly.case_retrieval status
```

The FastAPI service defaults to `127.0.0.1:8000`. See [[Retrieval System]] for routes and [[Case Law]] for the case index report.

## Evaluation and tests

```powershell
uv run python -m draftly.retrieval evaluate
uv run python -m draftly.retrieval evaluate-questions
uv run python -m draftly.retrieval evaluate-lsr
uv run pytest tests
uv run pytest apps/statute-browser/test_statute_browser.py -q
uv run python ocr-benchmark/runner.py stub
```

The `evaluate` CLI expects the demo gold CSV, which is absent from the tracked checkout. The commands target different benchmarks and result folders. See [[Benchmarks and Lawyer Review]] for what each evaluation supports. `ocr-benchmark/README.md` documents the offline stub, dry-run option and provider-backed runs.

## Film preview

```powershell
Set-Location final-submission/project-video
npm ci
npm run studio -- --port=3010
```

The film README documents `npm run check:full`, the fast render with pre-existing opening footage and FFmpeg, and `npm run render:full:standalone`. See [[Papers and Deliverables]] for the reported export.
