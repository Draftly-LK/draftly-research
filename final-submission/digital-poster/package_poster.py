"""Package the offline poster, source files and screen-ready PNG."""
from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED
import hashlib
import json

ROOT = Path(__file__).resolve().parent
NAMES = ['index.html','poster.css','poster.js','poster-content.html',
         'build_poster.py','render-poster.cjs','package_poster.py','README.md',
         'POSTER-PLAN.md','FINAL-REVIEW.md','asset-sources.json','validation.json','draftly-digital-poster.png',
         'render-link-hub.cjs','link-hub-validation.json','link-hub-deployment.json','link-hub-assets.json',
         'link-hub-mobile.png','link-hub-desktop.png','LINK-HUB-PLAN.md','build_link_hub.py',
         'link-hub-poster-build.json','check-link-hub-interactions.cjs','link-hub-interaction-validation.json',
         'link-hub-viewer-desktop.png','link-hub-viewer-mobile.png']
paths = [ROOT / name for name in NAMES]
paths += sorted(p for folder in ['assets','images','link-hub'] for p in (ROOT / folder).rglob('*') if p.is_file())
manifest = {p.relative_to(ROOT).as_posix():hashlib.sha256(p.read_bytes()).hexdigest() for p in paths}
with ZipFile(ROOT / 'draftly-digital-poster-html.zip','w',ZIP_DEFLATED,compresslevel=6) as archive:
    for path in paths:
        archive.write(path,path.relative_to(ROOT).as_posix())
    archive.writestr('sha256-manifest.json',json.dumps(manifest,indent=2)+'\n')
with ZipFile(ROOT / 'draftly-digital-poster-html.zip') as archive:
    assert archive.testzip() is None
    for name,digest in manifest.items():
        assert hashlib.sha256(archive.read(name)).hexdigest() == digest
print('Offline package verified:',len(paths),'files,',round((ROOT / 'draftly-digital-poster-html.zip').stat().st_size/1e6,2),'MB')
