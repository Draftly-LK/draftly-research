# OCR and Document Processing

The document work covers converting legal sources into text, parsing document layouts, and testing candidate field extraction on scanned conveyancing pages. The benchmark compares OCR and extraction runs on shared material, with separate metrics for transcript quality, field values and where the values came from.

## What we built

- `src/parsers/` contains layout and archive parsing helpers. `scripts/convert_to_text.py`, `scripts/deskew_pages.py` and `scripts/ocr_scanned_act.py` cover text conversion, image correction and scanned Act handling.
- `ocr-benchmark/` contains the benchmark runner, renderer, scoring code, schema, notebook and reports. The README describes the benchmark snapshot as four matters, 38 documents and 282 pages. Its labelled subset covers 37 fields in four documents from one matter.
- The benchmark defines original and preprocessed Gemini runs, an open-source box-engine baseline, crop rereads, detector-guided reads and disagreement review. A synthetic stub checks the scoring and provenance pipeline offline.
- Field values stay strings so identifiers keep leading zeroes. Critical identifiers use exact match. The scoring rules account for missing, unlabelled and ambiguous values separately.
- Current report artifacts include `ocr-benchmark/reports/metrics.json` and `ocr-benchmark/reports/vision-corpus-metrics.json`. Read their denominators and run configuration before quoting a score.

The research benchmark and the platform's hosted document adapter are separate pieces of work. The September platform snapshot describes hosted extraction as stubbed. See [[Product and Project Planning]] and [[Running the Research Code]].
