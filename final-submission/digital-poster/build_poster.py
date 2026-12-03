"""Build the offline, single-page poster from the installed Guizang template.

Run with Python:
  python final-submission/digital-poster/build_poster.py
Source media are copied without modifications. Poster-local user edits are preserved.
"""
from pathlib import Path
import json
import re
import shutil
import sys

ROOT = Path(__file__).resolve().parent
REPO = ROOT.parents[1]
SKILL = Path.home() / '.codex/skills/guizang-ppt-skill'
sys.path.insert(0, str(REPO / 'tmp/poster-plan/python-deps'))
import qrcode

DATASET = 'https://huggingface.co/datasets/lanka-legal-nlp/draftly-statutory-retrieval/tree/v1.0-paper-provisional'
PROJECT_HUB = 'https://draftly-lk.github.io/draftly-research/'
ASSETS = {
    '01-draftly-logo.png': 'final-submission/figures/brand-draftly-logo-blue.png',
    '01-hugging-face-logo.png': 'final-submission/presentation/assets/hugging-face-logo.png',
    '01-syllabus-guided-corpus.png': 'final-submission/research-paper/figures/syllabus-guided-corpus-paperbanana-v3.png',
    '01-benchmark-construction.svg': 'final-submission/research-paper/figures/benchmark-construction.svg',
    '01-retrieval-evaluation.png': 'final-submission/research-paper/figures/retrieval-evaluation-paperbanana-v3.png',
    '01-case-law-retrieval.png': 'final-submission/presentation/case-law/Draftly-Case-Law-Retrieval-PaperBanana-v3.png',
    '01-document-processing.png': 'final-submission/figures/platform-document-processing-v1-pipeline.png',
    '01-matter-agent-architecture.png': 'final-submission/figures/platform-matter-agent-service-architecture.png',
}
LOCAL_ASSETS = {
    'images/01-synthetic-matter-pipeline.png': {
        'based_on':'final-submission/presentation/assets/slide19-synthetic-matter-pipeline.png',
        'treatment':'User-supplied 3000x820 crop, retained as the editable poster asset. Never overwrite from the original slide.'
    }
}

def main():
    (ROOT / 'images').mkdir(exist_ok=True)
    (ROOT / 'assets').mkdir(exist_ok=True)
    for name, source in ASSETS.items():
        shutil.copy2(REPO / source, ROOT / 'images' / name)
    for name in LOCAL_ASSETS:
        if not (ROOT / name).exists():
            raise FileNotFoundError(f'Missing user-edited poster asset: {name}')
    qr = qrcode.QRCode(error_correction=qrcode.constants.ERROR_CORRECT_M, border=4, box_size=12)
    qr.add_data(PROJECT_HUB)
    qr.make(fit=True)
    # The 41-module matrix displays at 123 px, exactly three pixels per module.
    assert len(qr.get_matrix()) == 41, 'Update the QR display size if its URL changes.'
    qr.make_image(fill_color='black', back_color='white').save(ROOT / 'images/01-project-qr.png')
    shutil.copy2(SKILL / 'assets/motion.min.js', ROOT / 'assets/motion.min.js')
    shutil.copy2(SKILL / 'LICENSE', ROOT / 'assets/GUizang-LICENSE.txt')
    lucide = ROOT / 'assets/lucide.min.js'
    if not lucide.exists():
        downloaded = REPO / 'tmp/poster-plan/lucide.min.js'
        if downloaded.exists():
            shutil.copy2(downloaded, lucide)
        else:
            raise FileNotFoundError('Place lucide 0.468.0 UMD in assets/lucide.min.js before building.')
    template = (SKILL / 'assets/template.html').read_text(encoding='utf-8')
    template = template.replace('[REQUIRED] Replace with deck title', 'Draftly | Evidence-linked software and statutory retrieval')
    # Local system fonts keep the complete poster available without network requests.
    template = re.sub(r'<link[^>]+(?:fonts\.googleapis\.com|fonts\.gstatic\.com)[^>]*>\s*', '', template)
    theme = {'--ink':'#0a1f3d','--ink-rgb':'10,31,61','--paper':'#f1f3f5',
             '--paper-rgb':'241,243,245','--paper-tint':'#e4e8ec','--ink-tint':'#152a4a'}
    for key,value in theme.items():
        template = re.sub(re.escape(key)+r':[^;]+;',key+':'+value+';',template,count=1)
    template = template.replace('</head>', '<link rel="stylesheet" href="poster.css">\n</head>')
    template = template.replace('<!-- SLIDES_HERE -->', (ROOT / 'poster-content.html').read_text(encoding='utf-8'))
    notes = [{
        'id':'draftly-software-research-poster',
        'title':'Draftly: traceable evidence and complete statutory retrieval',
        'purpose':'Connect the implemented review workflow with the research question and its measured limits.',
        'talk':[
            'Follow a source document into a proposed fact, a lawyer decision, checks and a working draft. Point out the demo boundaries.',
            'Explain why a relevant section can omit a deciding definition or exception. The benchmark distinguishes indispensable provisions from supporting text.',
            'Describe the frozen corpus and scenario labels; the diagram marks the planned attorney-validation stage.',
            'Compare the four C@20 point estimates. Typed expansion did not demonstrate a gain over hybrid retrieval; the paired interval includes zero.',
            'Invite visitors to scan Explore Draftly for the project website, paper, public code and versioned datasets. Optional case-law and component diagrams describe separate studies or design snapshots.'
        ],
        'transition':'Continue with the full-size figures or the synthetic software demo as visitors request.'
    }]
    template = re.sub(r'const SPEAKER_NOTES = \[[\s\S]*?\];',
                      'const SPEAKER_NOTES = '+json.dumps(notes,ensure_ascii=False,indent=2)+';',template,count=1)
    template = template.replace('https://unpkg.com/lucide@latest/dist/umd/lucide.min.js','assets/lucide.min.js')
    template = template.replace("window.__lowPowerMode = stored === '1' || (stored === null && reduced);",'window.__lowPowerMode = true; // Static poster by default.')
    # A local file cannot import ES modules in ordinary Chrome. This single
    # poster uses no entrance sequence, so retain the animation companion but
    # bypass the module loader and its CDN fallback for truly offline viewing.
    template = re.sub(r'<script type="module">[\s\S]*?</script>',
                      '<script>window.__playSlide = function(){document.querySelectorAll("[data-anim]").forEach(el=>{el.style.opacity="1";el.style.transform="none";});};</script>',template)
    # Append the fit and figure-viewer extension; preserve the upstream presenter runtime.
    template = template.replace('</body>','<script src="poster.js"></script>\n</body>')
    template = '<!-- Adapted from Guizang, https://github.com/op7418/guizang-ppt-skill ; AGPL-3.0, see assets/GUizang-LICENSE.txt. -->\n'+template
    (ROOT / 'index.html').write_text(template,encoding='utf-8')
    external_assets = {
        'images/01-github-logo.svg': {
            'source':'https://brand.github.com/GitHub_Logos.zip',
            'member':'GitHub Logos/SVG/GitHub_Lockup_Black.svg'
        },
        'images/01-neurips-logo.svg': {
            'source':'https://neurips.cc/media/Press/NeurIPS_logo.svg',
            'media_kit':'https://neurips.cc/public/MediaKit'
        },
        'images/01-cse-logo.png': {
            'source':'https://cse.mrt.ac.lk/assets/logo/cse_logo.png',
            'department_site':'https://cse.mrt.ac.lk/'
        }
    }
    (ROOT / 'asset-sources.json').write_text(json.dumps({'copied_assets':ASSETS,'poster_local_assets':LOCAL_ASSETS,'external_assets':external_assets,'github_repository':'https://github.com/Draftly-LK/draftly-research','dataset_url':DATASET,'project_hub_url':PROJECT_HUB,'generated_assets':{'images/01-project-qr.png':{'url':PROJECT_HUB,'matrix_modules_with_quiet_zone':41,'display_pixels':123}},'template':str(SKILL / 'assets/template.html'),'lucide_version':'0.468.0'},indent=2)+'\n',encoding='utf-8')
    print('Built', ROOT / 'index.html')
    print('Source media copied unchanged:', len(ASSETS))

if __name__ == '__main__':
    main()
