# Draftly digital poster

The poster is a single 1920×1080 landscape canvas for the NUS/UOM Research
Project Showcase. Research occupies about 68% of the body width and software
about 32%, following the user's revised brief. It connects the software matter workflow to the statutory
retrieval study and includes the researcher contacts and public dataset link.
The 136 px header groups the title, affiliation, researcher contacts, NeurIPS
workshop acceptance, GitHub repository, Hugging Face dataset link and one
project-links QR. Removing
the footer gives the story area 896 px of height, 102 px more than the previous
layout. The research panels fit the source figures' proportions and preserve
their complete contents.
The final revision adds the department's CSE logo, a larger Draftly mark,
numbered research captions and a short explanation of complete retrieval.

## Open and display

Open `index.html` in Chrome or Edge. It works directly from the folder without
a server or internet access. Keep `poster.css`, `poster.js`, `images/` and
`assets/` beside it. Use the browser's full-screen mode for the venue display.

Click a figure to inspect it at a larger size. Press Esc or Close to return.
The hover controls at the bottom right include Figures + detail, where the
optional case-law and matter-agent images are available. Those two diagrams
are omitted from the static canvas to preserve spacing. The document-processing
design figure appears on the software side; the public GitHub link is in the header.
Their captions retain the separate pilot and historical design qualifications.

`draftly-digital-poster.png` is the 1920×1080 flattened image for display or
upload. Its single QR opens the
[Explore Draftly page](https://draftly-lk.github.io/draftly-research/), with the
project website, paper, both code repositories and two dataset releases.
The GitHub and Hugging Face badges also remain clickable in the HTML. The complete
offline HTML package is `draftly-digital-poster-html.zip`.

The original research figures contain fine detail. The static canvas provides
the story through readable captions and results; use the HTML figure viewer
to inspect internal labels. Eight source images were copied unchanged. The
workflow uses the user's 3000×820 crop at
`images/01-synthetic-matter-pipeline.png`; the builder preserves this local
asset and does not replace it with the uncropped slide image.

## Controls and notes

- P opens the inherited presenter interface, with notes and an optional
  audience window. Allow the browser popup when using that window.
- B toggles the template's static mode. The poster starts static and its whole
  content remains visible.
- Esc opens the template overview when no figure dialog is open.
- Append `?export=1` to the HTML address to hide the hover controls.

The retained presenter mode includes notes, timers and audience controls.
The shell, notes and preview fitting were checked; the complete live rehearsal,
annotation and audience-recovery workflow was not exercised. Presenter mode
is optional for this one-page poster.

## Edit and rebuild

Edit `poster-content.html` for the visible content, `poster.css` for layout and
`poster.js` for full-size figures and captions. Then rebuild:

```powershell
python final-submission/digital-poster/build_poster.py
node final-submission/digital-poster/render-poster.cjs
```

Run these commands from the repository root. The builder uses the installed
guizang skill template and the local source media listed in `asset-sources.json`.
QR generation needs the `qrcode` package (`pip install "qrcode[pil]"`), already
available locally under `tmp/poster-plan/python-deps`. The renderer uses the existing
`final-submission/project-video/node_modules/@remotion/renderer` dependency and local Chrome;
set `POSTER_CHROME` if Chrome is installed elsewhere.

The renderer writes `validation.json` and the PNG. It checks loaded images,
header, canvas and story boundaries at 1920×1080, fitting at 1366×768, visible figure viewing,
Esc dismissal and the presenter shell. The Hugging Face badge links to the
public `v1.0-paper-provisional` dataset URL.

## Project links page

The phone-friendly page is live at
[draftly-lk.github.io/draftly-research](https://draftly-lk.github.io/draftly-research/).
Its source is `link-hub/index.html`, `styles.css`, `poster-experience.css` and
`poster-experience.js`, with `draftly-logo.png`, `.nojekyll`, local `assets/`
and the `poster/` interactive slide. GitHub Pages publishes this folder's
contents from the root of the separate `showcase-links` branch. The verified
deployment commit and file hashes are in `link-hub-deployment.json`.
The research working tree on `main` was not committed or deployed.

The approved poster appears near the top, with a second access point at the
bottom. Open it to fit the whole image or focus on software, research or results.
Zoom with +/−, the wheel or a touch pinch; drag to move. Keyboard +/− zooms,
0 fits, and arrow keys pan when the image area has focus. Close or Esc restores
focus to the link that opened it. Fullscreen and PNG download are available.
The separate interactive slide enlarges any of the seven figures.

Share uses the device's share dialog, then clipboard copying where available,
or a selectable URL if copying is blocked. The header uses the Draftly logo
and name on the left and the CSE logo with the full university, department and
faculty affiliation at the top right. The affiliation moves from the footer
to this header; on phones it wraps below the brand and navigation. The
“Explore the poster” button and hover label are removed; clicking the poster
or its section buttons still opens the viewer. The supervisor's name uses the same 13 px
type and weight as the team names.

Edit the page and run these commands from the repository root:

```powershell
python final-submission/digital-poster/build_link_hub.py
node final-submission/digital-poster/render-link-hub.cjs
node final-submission/digital-poster/check-link-hub-interactions.cjs
```

The builder copies the approved PNG without changes and prepares a web copy
of the existing slide, with proportionally resized WebP figures and local
runtime licenses. Original images remain unchanged. The build needs Pillow;
the browser checks use the existing Remotion renderer and local Chrome.
Copy the complete `link-hub/` contents to a checkout of `showcase-links`,
review the diff, commit and push that branch. Keep the existing Pages URL so
the displayed QR continues working. The published site needs no build step.

The six destination links were verified on 12 October 2026. Both dataset
links use the paper's version tags. The benchmark includes evaluation tools;
its labels remain provisional. The Act source index provides metadata and
source links. The page now includes the Draftly, GitHub, Hugging Face, NeurIPS
and CSE identities, a screenshot of the live landing page, its favicon and a
thumbnail of the actual paper. The six links retain their destinations.
The desktop resource grid becomes a single column on phones; all assets load
locally. Poster image, download and resource links work without JavaScript;
JavaScript adds the viewer and sharing controls. Asset provenance is recorded in
`link-hub-assets.json`.

The hub passed image-loading, text-boundary and layout checks at 320, 390, 768,
1024 and 1440 px widths. Mouse, touch, keyboard, fullscreen, focus restoration,
copy-link fallback and no-JavaScript checks passed. All seven standalone
figures load on desktop and phone. Browser checks emulate touch; native mobile
share-sheet appearance was not inspected. Published file hashes match the
local files; see `link-hub-deployment.json`.

## Sources and attribution

Numbers come from `final-submission/research-paper/paper-numbers.tex` and `tables/main.tex`.
The main workflow image describes a synthetic hosted demo; the document
processing image is a historical design reference. Dataset labels remain
provisional and await lawyer validation. Registration-ready export awaits
legal verification.

The HTML runtime adapts [Guizang's original skill](https://github.com/op7418/guizang-ppt-skill),
using the editorial comparison layout and Indigo Porcelain palette. Its
AGPL-3.0 license is preserved in `assets/GUizang-LICENSE.txt`; the full adapted
source is included. Lucide 0.468.0 is local, with its license in `assets/`.
The supplied Hugging Face logo identifies the dataset host and implies no
sponsorship.
The unchanged GitHub logo comes from the official
[GitHub logo package](https://brand.github.com/foundations/logo) and links to
the verified public [project repository](https://github.com/Draftly-LK/draftly-research).
The unmodified NeurIPS logo comes from the official
[NeurIPS media kit](https://neurips.cc/public/MediaKit). Its adjacent label
identifies the recorded NeurIPS 2026 GlobalSouthAI workshop paper acceptance.
The department logo is the unchanged image served by the
[official CSE website](https://cse.mrt.ac.lk/assets/logo/cse_logo.png).
See `FINAL-REVIEW.md` for the final content and display checks.
