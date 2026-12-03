# PowerPoint poster exports

Both files contain one portrait slide sized 61 by 85 cm.

- `poster.pptx`: exact appearance, using a 200 dpi image of the final PDF.
  The whole poster is one picture. Use this version to preserve the design.
- `poster-editable.pptx`: title, body, captions and result values are native
  PowerPoint text boxes. Research figures, logos, rules and panel artwork are
  preserved as one background image. It is not a fully editable vector poster.
  Font metrics can vary; inspect this version in PowerPoint before printing.

Rebuild from the current PDF with
`python final-submission/neurips-poster-presentation/convert-poster-to-pptx.py`.
The PDF must be refreshed from the HTML first if the source poster changes.
The conversion script reads `review/poster-print-geometry.json` to keep text
inside the original SVG benchmark diagram with its artwork. After HTML layout
changes, refresh that geometry file from the unscaled browser layout along
with the PDF before rebuilding.

Slide dimensions, shape bounds and editable text were checked. The exact
version's embedded image was inspected. An actual render of the editable
version in Microsoft PowerPoint has not been verified.
