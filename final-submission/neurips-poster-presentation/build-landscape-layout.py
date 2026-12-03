"""Derive the 140 x 90 cm landscape (3-column) layout from poster-layout.html.

The portrait layout stays the single source of poster text. This script copies its
panels into three columns, scales every mm/pt value in its stylesheet, and appends
landscape-only overrides. Run it, then build-poster.py, after any content edit.
"""
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent
SCALE = 1.50  # type and spacing scale relative to the 61 x 85 cm poster
W, H = 1400, 900  # mm

src = (ROOT / 'poster-layout.html').read_text(encoding='utf-8')
head, rest = src.split('<style>', 1)
style, body = rest.split('</style>', 1)


def scale(m):
    value = float(m.group(1)) * SCALE
    return f'{value:.4g}{m.group(2)}'


# Scale lengths and type; leave the 1-3 px hairlines, percentages and SVG alone.
style = re.sub(r'(?<![\w.#-])(\d+(?:\.\d+)?)(mm|pt)\b', scale, style)
style = re.sub(r'@page\{size:[^}]*\}', '', style)
style = re.sub(r'@media print\{.*?\}\}', '', style, flags=re.S)

PANELS = re.findall(r'<section class="panel.*?</section>', body, flags=re.S)
assert len(PANELS) == 6, len(PANELS)
groups = [PANELS[0:2], PANELS[2:4], PANELS[4:6]]
columns = ''.join(f'<div class="column c{i + 1}">' + '\n'.join(g) + '</div>' for i, g in enumerate(groups))
body = re.sub(r'<main class="columns">.*?</main>', lambda m: f'<main class="columns">{columns}</main>', body, flags=re.S)
body = body.replace('61 × 85 cm · poster', '140 × 90 cm · landscape poster')

LANDSCAPE = f"""
.poster{{width:{W}mm;height:{H}mm;padding:20mm 24mm 22mm;gap:10mm}}
.header{{grid-template-columns:230mm minmax(0,1fr) 190mm;gap:12mm;padding-bottom:8mm;border-bottom-width:3px}}
.institution-logos img{{height:80mm}}.conference-logo{{width:190mm;height:80mm}}
h1{{font-size:96pt;margin-bottom:4mm}}h1 span{{font-size:58pt;margin-top:2mm}}
.authors{{font-size:36pt}}.affiliation{{font-size:29pt}}.emails{{font-size:24pt}}
.columns{{grid-template-columns:repeat(3,minmax(0,1fr));gap:14mm}}
.column{{gap:11mm}}
.figure.shrink img{{width:88%}}.figure.corpus-fig img{{width:84%}}
@page{{size:{W}mm {H}mm;margin:0}}
@media print{{html,body{{background:white;width:{W}mm;height:{H}mm}}.tools{{display:none!important}}.stage{{margin:0!important;width:{W}mm!important;height:{H}mm!important}}.poster{{transform:none!important;print-color-adjust:exact;-webkit-print-color-adjust:exact}}}}
"""
body = body.replace('Provision for<br>', 'Provision for ')
out = head + '<style>' + style + LANDSCAPE + '</style>' + body
out = out.replace('</title>', ' (140 × 90 cm)</title>', 1)
(ROOT / 'poster-landscape-layout.html').write_text(out, encoding='utf-8')
print('Wrote', ROOT / 'poster-landscape-layout.html')
