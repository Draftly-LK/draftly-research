"""Export a faithful poster slide and a companion with editable PDF text."""
from pathlib import Path
from io import BytesIO
import json
import pymupdf
from pptx import Presentation
from pptx.util import Cm, Pt
from pptx.dml.color import RGBColor
from pptx.enum.text import MSO_ANCHOR

ROOT = Path(__file__).resolve().parent
PDF = ROOT / 'poster.pdf'
REVIEW = ROOT / 'review'
REVIEW.mkdir(exist_ok=True)
doc = pymupdf.open(PDF)
assert len(doc) == 1
page = doc[0]
width, height = page.rect.width, page.rect.height

# Figure rectangles exported from the final HTML at unscaled print dimensions.
# Preserve the SVG benchmark labels within the original image artwork.
geometry = json.loads((REVIEW / 'poster-print-geometry.json').read_text(encoding='utf-8-sig'))
css_width, css_height = geometry['w'], geometry['h']
figure_css = [(r['x'], r['y'], r['w'], r['h']) for r in geometry['figures']]
figures = [pymupdf.Rect(x * width / css_width, y * height / css_height,
                        (x + w) * width / css_width, (y + h) * height / css_height)
           for x, y, w, h in figure_css]


def new_presentation():
    p = Presentation()
    p.slide_width, p.slide_height = Cm(61), Cm(85)
    p.core_properties.title = 'Does Statutory Structure Help? — GlobalSouthAI poster'
    p.core_properties.subject = 'Portrait research poster, 61 × 85 cm'
    return p, p.slides.add_slide(p.slide_layouts[6])


def render(p):
    return p.get_pixmap(dpi=200, alpha=False).tobytes('png')


# The primary conversion preserves every visual detail of the supplied PDF.
faithful, slide = new_presentation()
slide.shapes.add_picture(BytesIO(render(page)), 0, 0,
                         width=faithful.slide_width, height=faithful.slide_height)
slide.notes_slide.notes_text_frame.text = (
    'Single-slide poster at 61 × 85 cm. This version preserves the source PDF '
    'as a high-resolution image. Use poster-editable.pptx for editable text. '
    'Original research figures and provisional-label qualifications are retained.')
faithful.save(ROOT / 'poster.pptx')

# Preserve the figure artwork, panel fills, logos and rules, and place editable
# text on top. Text inside the original benchmark figure stays in its artwork.
spans = []
for block in page.get_text('dict')['blocks']:
    for line in block.get('lines', []):
        for span in line['spans']:
            box = pymupdf.Rect(span['bbox'])
            if not any(r.contains(box.tl + (box.br - box.tl) * .5) for r in figures):
                spans.append(span)

background_doc = pymupdf.open(PDF)
background = background_doc[0]
for span in spans:
    background.add_redact_annot(pymupdf.Rect(span['bbox']), fill=False, cross_out=False)
background.apply_redactions(images=0, graphics=0)
editable, slide = new_presentation()
slide.shapes.add_picture(BytesIO(render(background)), 0, 0,
                         width=editable.slide_width, height=editable.slide_height)
sx, sy = editable.slide_width / width, editable.slide_height / height
link_rects = [(pymupdf.Rect(x['from']), x['uri']) for x in page.get_links() if x.get('uri')]

for i, span in enumerate(spans):
    text = span['text']
    if not text.strip():
        continue
    r = pymupdf.Rect(span['bbox'])
    # Office uses its own font ascent, so align from the recorded PDF baseline.
    font_name = span['font']
    family = 'Georgia' if font_name.startswith('Georgia') else (
        'Cambria Math' if 'Cambria' in font_name else 'Arial')
    size = span['size']
    top = span['origin'][1] - size * (0.94 if family == 'Georgia' else 0.93)
    shape = slide.shapes.add_textbox(round(r.x0 * sx), round(top * sy),
                                    round((r.width + size * .6) * sx),
                                    round(size * 1.6 * sy))
    shape.name = f'Editable text {i:03d}: {text[:50]}'
    tf = shape.text_frame
    tf.word_wrap = False
    tf.margin_left = tf.margin_right = tf.margin_top = tf.margin_bottom = 0
    tf.vertical_anchor = MSO_ANCHOR.TOP
    paragraph = tf.paragraphs[0]
    paragraph.space_before = paragraph.space_after = Pt(0)
    paragraph.line_spacing = 1.0
    run = paragraph.add_run()
    run.text = text
    run.font.name = family
    run.font.size = Pt(size)
    run.font.bold = bool(span['flags'] & 16)
    run.font.italic = bool(span['flags'] & 2)
    color = span['color']
    run.font.color.rgb = RGBColor((color >> 16) & 255, (color >> 8) & 255, color & 255)
    for rect, uri in link_rects:
        if rect.intersects(r) and rect.get_area() > 0:
            run.hyperlink.address = uri
            break

slide.notes_slide.notes_text_frame.text = (
    'Editable-text companion of poster.pptx. Body copy, title, table values and '
    'captions are native PowerPoint text boxes. Research figures, logos, rules '
    'and panel artwork are preserved as a background image. PowerPoint font '
    'metrics may vary slightly; use poster.pptx for exact visual reproduction. '
    'Source: poster.pdf; rebuild with convert-poster-to-pptx.py.')
editable.save(ROOT / 'poster-editable.pptx')

report = {}
for name in ['poster.pptx', 'poster-editable.pptx']:
    p = Presentation(ROOT / name)
    assert len(p.slides) == 1
    assert p.slide_width == Cm(61) and p.slide_height == Cm(85)
    report[name] = {'slides': len(p.slides), 'size_cm': [61, 85],
                    'native_text_boxes': sum(s.has_text_frame for s in p.slides[0].shapes),
                    'bytes': (ROOT / name).stat().st_size}
(REVIEW / 'pptx-conversion.json').write_text(json.dumps(report, indent=2), encoding='utf-8')
print(json.dumps(report, indent=2))
