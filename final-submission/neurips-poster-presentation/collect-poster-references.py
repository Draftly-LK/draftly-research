"""Download public posters, retaining only single-page portrait originals."""
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
from urllib.parse import urljoin
import re, json, subprocess, html, hashlib
import pymupdf
import sys
sys.stdout.reconfigure(encoding="utf-8")

ROOT = Path(__file__).resolve().parent
OUT = ROOT / 'poster-references'
OUT.mkdir(exist_ok=True)
(OUT / 'previews').mkdir(exist_ok=True)
source = (ROOT / 'review/icml-gallery.html').read_text(encoding='utf-8')
candidates = [dict(title='The Trilemma of Truth in Large Language Models',
                   venue='NeurIPS 2025 Mechanistic Interpretability Workshop',
                   page='https://zenodo.org/records/17725915',
                   url='https://zenodo.org/records/17725915/files/NeurIPS_ToT_Poster_v2.pdf?download=1')]
for match in re.finditer(r'<a class=poster-pdf href=([^\s>]+)', source):
    before = source[:match.start()]
    titles = re.findall(r'<a\b[^>]*class=poster-title[^>]*>(.*?)</a>', before, re.S)
    title = re.sub('<[^>]+>', '', titles[-1]) if titles else match[1]
    candidates.append(dict(title=html.unescape(title),
        venue='ICML 2026 Mechanistic Interpretability Workshop',
        page='https://mechinterpworkshop.com/posters/',
        url=urljoin('https://mechinterpworkshop.com/', match[1])))


def fetch(pair):
    i, c = pair
    dest = OUT / f'candidate-{i:03d}.pdf'
    try:
        subprocess.run(['curl.exe', '-f', '-L', '-sS', '--max-time', '35',
                        '--max-filesize', '30000000', c['url'], '-o', str(dest)],
                       check=True, capture_output=True)
        doc = pymupdf.open(dest)
        if len(doc) != 1:
            return None
        w, h = doc[0].rect.width, doc[0].rect.height
        if w >= h:
            return None
        text = doc[0].get_text()
        if 'add your information' in text.lower():
            return None
        return dict(c, candidate=i, width_pt=w, height_pt=h, pdf_title=text[:200])
    except Exception as e:
        print(str(e)[:180], flush=True)
        return None


selected = []
for start in range(0, len(candidates), 5):
    batch = list(enumerate(candidates))[start:start+5]
    with ThreadPoolExecutor(max_workers=5) as pool:
        for result in pool.map(fetch, batch):
            if result and len(selected) < 10:
                n = len(selected) + 1
                slug = re.sub(r'[^a-z0-9]+', '-', result['title'].lower()).strip('-')[:70]
                name = f'{n:02d}-{slug}'
                old = OUT / f'candidate-{result.pop("candidate"):03d}.pdf'
                path = OUT / (name + '.pdf')
                old.replace(path)
                result['file'] = path.name
                result['sha256'] = hashlib.sha256(path.read_bytes()).hexdigest()
                doc = pymupdf.open(path)
                scale = 1100 / doc[0].rect.height
                doc[0].get_pixmap(matrix=pymupdf.Matrix(scale, scale), alpha=False).save(OUT / 'previews' / (name + '.png'))
                result['preview'] = 'previews/' + name + '.png'
                selected.append(result)
                print(f'Kept {n}: {result["title"][:75]} ({result["width_pt"]:.0f} x {result["height_pt"]:.0f} pt)', flush=True)
    if len(selected) >= 10:
        break
# These are only this script's unselected candidate downloads, inside OUT.
for path in OUT.glob('candidate-*.pdf'):
    path.unlink()
(OUT / 'sources.json').write_text(json.dumps(selected, indent=2, ensure_ascii=False), encoding='utf-8')
print(f'Collected {len(selected)} portrait posters.', flush=True)
