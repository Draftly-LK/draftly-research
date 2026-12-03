"""Publishable companions for the hub; the approved poster sources stay unchanged."""
from pathlib import Path
import hashlib
import json
import shutil
from PIL import Image

ROOT = Path(__file__).resolve().parent
HUB = ROOT / 'link-hub'
SLIDE = HUB / 'poster'


def main():
    (SLIDE / 'images').mkdir(parents=True, exist_ok=True)
    (SLIDE / 'assets').mkdir(exist_ok=True)
    shutil.copy2(ROOT / 'draftly-digital-poster.png', HUB / 'assets/draftly-poster.png')
    mapping = {}
    derivatives = []
    for source in sorted((ROOT / 'images').iterdir()):
        if not source.is_file():
            continue
        relative = 'images/' + source.name
        if source.suffix == '.png' and source.stat().st_size > 500_000:
            destination = SLIDE / 'images' / (source.stem + '.webp')
            with Image.open(source) as original:
                rendered = original.copy()
                rendered.thumbnail((2560, 2560), Image.Resampling.LANCZOS)
                rendered.save(destination, format='WEBP', quality=95, method=6)
                dimensions = list(rendered.size)
            mapping[relative] = 'images/' + destination.name
            derivatives.append({'source':relative, 'web_file':mapping[relative],
                                'dimensions':dimensions, 'quality':95,
                                'source_sha256':hashlib.sha256(source.read_bytes()).hexdigest()})
        else:
            shutil.copy2(source, SLIDE / relative)
    for name in ['index.html', 'poster.css', 'poster.js']:
        text = (ROOT / name).read_text(encoding='utf-8')
        for source, destination in mapping.items():
            text = text.replace(source, destination)
        if name == 'index.html':
            text = text.replace('</head>', '<link rel="stylesheet" href="web-viewer.css">\n</head>')
        (SLIDE / name).write_text(text, encoding='utf-8')
    for source in (ROOT / 'assets').iterdir():
        if source.is_file():
            shutil.copy2(source, SLIDE / 'assets' / source.name)
    (SLIDE / 'web-viewer.css').write_text('''/* Web-only adjustments for the existing figure viewer. */
#figure-viewer[open]{display:grid;grid-template-rows:auto auto minmax(0,1fr) auto;gap:8px;height:100dvh;padding:20px;overflow:hidden}
.gallery-tabs{flex-wrap:nowrap;overflow-x:auto;min-height:44px;margin:0;padding-bottom:4px}
.gallery-tab{white-space:nowrap;flex:none;min-height:40px}
.viewer-image{height:100%;min-height:0;object-fit:contain}
.viewer-note{margin:0;max-height:24vh;overflow:auto}
@media(max-width:600px){#figure-viewer[open]{padding:12px}.viewer-head{gap:10px;min-height:44px}.viewer-head h2{font-size:19px}.viewer-close{min-height:44px;white-space:nowrap}.viewer-note{font-size:14px}.gallery-tab{font-size:12px}}
''', encoding='utf-8')
    manifest = {'poster_download':'assets/draftly-poster.png',
                'poster_sha256':hashlib.sha256((ROOT / 'draftly-digital-poster.png').read_bytes()).hexdigest(),
                'interactive_slide':'poster/index.html', 'figure_derivatives':derivatives,
                'runtime':'Existing guizang editorial single-slide runtime; licenses in poster/assets/',
                'source_assets_unchanged':True}
    (ROOT / 'link-hub-poster-build.json').write_text(json.dumps(manifest, indent=2)+'\n', encoding='utf-8')
    # Match Git's served bytes on Windows as well as Unix.
    for target in HUB.rglob('*'):
        if target.is_file() and target.suffix in {'.html', '.css', '.js', '.svg', '.txt'}:
            content = target.read_text(encoding='utf-8')
            target.write_text(content, encoding='utf-8', newline='\n')
    total = sum(p.stat().st_size for p in SLIDE.rglob('*') if p.is_file())
    print('Prepared interactive slide:', round(total / 1e6, 2), 'MB; download matches approved PNG.')


if __name__ == '__main__':
    main()
