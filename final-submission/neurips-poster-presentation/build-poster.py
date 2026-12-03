"""Build the two-column editorial poster, with embedded original assets."""
from pathlib import Path
import base64
import hashlib
import json

ROOT = Path(__file__).resolve().parent


def image(name):
    path = ROOT / name
    mime = 'image/svg+xml' if path.suffix.lower() == '.svg' else 'image/png'
    return 'data:' + mime + ';base64,' + base64.b64encode(path.read_bytes()).decode()


assets = {'UNIVERSITY': 'University_of_Moratuwa_logo.png',
          'CSE': '01-cse-logo.png',
          'NEURIPS': 'NeurIPS-logo-blk-txt@2x-AKkiyw.tmp_.png',
          'BENCHMARK': '01-benchmark-construction.svg',
          'CORPUS': '01-syllabus-guided-corpus.png',
          'RETRIEVAL': '01-retrieval-evaluation.png', 'QR': '01-project-qr.png',
          'DIFFICULTY': 'difficulty-chart.svg'}
for layout, output in [('poster-layout.html', 'poster.html'),
                       ('poster-landscape-layout.html', 'poster-landscape.html')]:
    if not (ROOT / layout).exists():
        continue
    html = (ROOT / layout).read_text(encoding='utf-8')
    for token, name in assets.items():
        html = html.replace('src="' + token + '"', 'src="' + image(name) + '"')
    (ROOT / output).write_text(html, encoding='utf-8')
    print('Built', ROOT / output)
(ROOT / 'poster-assets' / 'asset-manifest.json').write_text(json.dumps({
    k: {'source': v, 'sha256': hashlib.sha256((ROOT / v).read_bytes()).hexdigest()}
    for k, v in assets.items()}, indent=2), encoding='utf-8')
