# Poster review and redesign

Reviewed 15 November 2026. The active artifact is `poster.html`.
The review compares the original poster with the ten local reference posters.
It is a design and source-fidelity review, not attorney validation.

## Latest requested changes

The latest output centers title, subtitle and authors, with UoM/CSE at left
and NeurIPS at right. The event line, opening takeaway and text footer are
removed. The retained resource QR is enlarged to 46 mm in the last right panel.
The table now has a clean grid and one highlighted final hierarchical row.
Highest numerical values per metric are bold; all 49 numbers match the original
paper rows after reordering. The new panel 6 heading is "Research takeaways and
next steps." Native yellow result styling is removed; source image colors stay.

Latest measurements: 2762 px available in the body; left and right columns are
2521 and 2627 px. All panels and table cells fit horizontally; the two columns,
three figures and three header logos remain on one 61 by 85 cm page. The final
preview was inspected. Both PowerPoints were refreshed: image-based primary and
150-text-box editable companion, whose application rendering is unverified.
These values supersede older numerical layout measurements in this document.

## Findings in the previous design

- The title, section headings and body did not form a strong visual hierarchy.
  The main result appeared halfway down the page without a prominent opening
  takeaway.
- Long prose blocks and repeated explanations made the two columns feel like
  a paper page rather than a conference poster.
- Thin rules and small labels gave sections little visual identity. The reader
  had to work to distinguish the question, data, method and interpretation.
- Count summaries, the complete-recall definition and uncertainty needed
  stronger grouping. The final legal-validation qualification was easy to miss.

## What the reference set shows

These are layout observations, not endorsements of the underlying research.
See `poster-references/gallery.html` for the original files and attribution.

| Reference | Useful pattern | Decision for Draftly |
| --- | --- | --- |
| 01: Trilemma of Truth | Main finding before detail; two reading columns | Put the qualified main finding directly below the title |
| 02: Crosscoder features | Evidence organized around a negative result | Make the comparison and interval one results panel |
| 03: MultiSTEVE | Distinctive newspaper sections and visual rhythm | Use clear section identity, without adopting newspaper decoration |
| 04: Vision-language binding | A concise claim and large diagrams within columns | Keep the supplied retrieval diagram at the full column width |
| 05: Shared geometry | Numbered questions, evidence and short interpretations | Use a clear reading sequence with numbered section headings |
| 06: Tokens to policy | Method and results separated into clear groups | Keep corpus construction distinct from evaluation |
| 07: Dark subspace | Short evidence panels, highlighted implications and visible scope | Use lightly bordered panels, a result summary and an explicit next step |
| 08: Small transformers | Conventional dense academic columns | Avoid its fine-print density on the smaller workshop canvas |
| 09: SAE dependence | Simple method sequence, but large open regions | Retain the clarity while avoiding empty fixed-height sections |
| 10: Subliminal learning | Claim-first hierarchy and short takeaway strips | Put the conclusion near the top and the interpretation beside the evidence |

The set is mixed: one NeurIPS 2025 workshop poster and nine PDFs linked from an
ICML 2026 workshop gallery. Reference 09's internal event label differs from
its gallery context. Do not describe the set as ten NeurIPS posters.

## Subsequent requested additions

The latest artifact has title/authors and a top-right group of UoM, CSE and
NeurIPS logos in two header columns. The benchmark-construction SVG was added
inside the left body column. All three original research figures are embedded
without changing their bytes, cropping or stretching. The benchmark caption
notes its schematic validation panel and the planned three-independent-rater
protocol; no completed legal validation is implied.

The table now has all seven metrics from the paper, with seven system rows.
Table values were populated directly from tables/main.tex. Numerical cells use
16 pt and headers 13.5 pt, with C@20 highlighted. Original figure labels retain
their source sizes; the benchmark diagram contains fine detail and benefits
from the HTML's 100% view. These updates supersede the earlier two-figure
layout and its numerical height measurements below.

Latest browser check: available body height 2374.66 px; column heights 2328 and
2337 px. All three figures stay inside their columns. All logos and figures
load, and no table cell or panel has horizontal overflow. The PDF was checked
to contain the poster title and exactly one page. No slide deck was recreated.

## Final design

The poster has a white canvas, editorial serif display type, blue section
headings and restrained gold emphasis. The typography develops the Guizang
editorial style into a conference-poster layout.

The main body has exactly two columns with three panels in each:

| Left | Right |
| --- | --- |
| Legal bundle and complete-recall metric | Seven-retriever comparison |
| Statutory corpus and original corpus figure | Results table, headline scores and paired uncertainty |
| Benchmark construction and provisional-label status | Error diagnosis, limitations and next steps |

The header and takeaway span the canvas. Both original supplied research PNGs
remain entirely inside individual columns, without cropping or stretching.
The footer retains one resource QR and the project URL.

Text was shortened rather than used to stretch fixed-height blocks. Main body
copy is 20 pt, section headings 32 pt, the title question 55 pt and the full
subtitle 39 pt. Captions are 16 pt; footer references are 13 pt. The canvas
remains 61 by 85 cm. These are documented adaptations of the template's
starting typography sizes.

## Verification

- The browser export is one page at approximately 609.94 by 849.88 mm; the
  small difference from CSS dimensions is browser PDF rounding.
- Both embedded research images match their supplied originals by SHA-256.
- Both figures load, preserve their original aspect ratios and stay within
  column boundaries.
- Available body height: 2374.66 CSS pixels. Left column: 2371.60 pixels;
  right column: 2363.32 pixels. Both fit. Their ends differ by 8.28 pixels,
  approximately 2.2 mm at print size.
- Column-to-footer gaps are 29.51 and 37.79 pixels. No panel reports internal
  horizontal or vertical overflow.
- The rendered PDF and preview were visually inspected, including the header,
  both figures, results and the bottom boundary. Original and intermediate
  copies are retained under `review/`.
- The seven result rows, paired difference and confidence interval retain the
  values in the paper. Provisional-label scope remains visible near the main
  finding and in the benchmark panel.

Author order follows the supplied NeurIPS metadata. Its discrepancy with the
local paper source remains a final author decision. No upload or printing
order has been made. Physical printing, independent final artifact review and
attorney validation have not been performed.

## Editable sources

Edit `poster-layout.html`, then run `python final-submission/neurips-poster-presentation/build-poster.py`
from the repository root. The builder embeds the original image files and
updates the asset manifest. Regenerate the PDF and PNG after changing the HTML.
