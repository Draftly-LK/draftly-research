# Final poster review

Reviewed on 12 October 2026 for the NUS/UOM project showcase.

## Final changes

- Replaced the earlier dataset QR with one project-links QR after the user chose GitHub Pages.
- Published a mobile-friendly hub for the website, paper, two code repositories and two dataset releases.
- Redesigned that hub with project and platform logos, landing-page and paper previews, and a responsive resource grid.
- Added the approved poster near the top, a zoomable viewer and a separate interactive slide with seven figures.
- Enlarged the header's Draftly identity and matched the supervisor's name size to the team names.
- Moved the CSE logo and full affiliation from the footer to the top-right header and removed the “Explore the poster” button and hover label.
- Added the unchanged CSE department logo from the official department website.
- Enlarged the Draftly mark and fixed the subtitle's line break.
- Preserved the user's 3000×820 workflow crop and changed the builder to keep it.
- Numbered the research stages and explained complete retrieval and score averaging.
- Kept the research emphasis, provisional labels and negative finding.
- Removed the sentence about four-or-more-provision questions at the user's request.
- Added a bottom takeaway: “Complete legal support requires finding every indispensable provision.”

## Content checks

The four displayed C@20 scores match `final-submission/research-paper/tables/main.tex`:
28.1%, 34.4%, 37.5% and 31.2%. The corpus and benchmark counts, test split,
paired difference and interval match `paper-numbers.tex`. These remain results
against proposed labels.

All four researcher names and contacts, department, faculty and university
are present. The NeurIPS label specifies the GlobalSouthAI workshop. The
software figure is labelled as a synthetic demo and the document-processing
diagram as a historical design reference.

## Display and delivery checks

| Check | Result |
| --- | --- |
| Export dimensions | 1920×1080, landscape 16:9 |
| Header, canvas and story bounds | No overflow |
| Image loading with external network blocked | All poster images loaded |
| Figure viewer | All seven figures loaded visibly; Esc returned to the poster |
| Smaller display | 1366×768 proportional fitting passed |
| Project access | One 123 px QR to the live links page; GitHub and Hugging Face badges remain clickable |
| QR scan check | Decoded from the complete 1920×1080 PNG to the verified GitHub Pages URL |
| Public destinations | All six hub destinations verified; both dataset links use paper version tags |
| Links-page display | No horizontal or card-text overflow at 320, 390, 768, 1024 or 1440 px; all six cards meet the 44 px touch-height check |
| Poster interaction | Section presets, zoom, drag, emulated touch pinch, fullscreen, keyboard focus and Esc dismissal passed |
| Progressive enhancement | PNG, download and six resources remain accessible without JavaScript; copy confirmation and blocked-clipboard fallback passed |
| Hosted interactive slide | All seven figures loaded visibly at desktop and phone sizes; presenter notes validated |
| Published page | GitHub Pages build succeeded; all published file hashes match local source |
| Source media | Eight copied images match; user workflow crop retained byte-for-byte |
| Presenter notes | One slide, one note record; validator reported no errors or warnings |
| Offline archive | ZIP integrity and packaged-file SHA-256 manifest verified |

The complete research figures remain dense at 1080p. Their captions, key
results and reading order are visible on the static poster; the HTML viewer
provides larger views for inspecting fine internal labels. Optional case-law
and matter-agent diagrams stay in that viewer.

The final interaction review fixed keyboard focus when a zoom control becomes
disabled, fullscreen targeting, modal Tab cycling and the mobile scrollbar
gutter. The unchanged downloadable PNG matches the approved source. WebP
derivatives preserve each complete figure and leave the user's crop unchanged.

Full presenter rehearsal and audience-window recovery were not exercised.
Native mobile share-sheet appearance was not inspected; touch gestures were
checked using Chrome's touch emulation.
Supervisor feedback and event submission remain separate; no message or
event upload was sent. The links page, assets and hosted poster were published
on `showcase-links`; `link-hub-deployment.json` records the verified commit.
