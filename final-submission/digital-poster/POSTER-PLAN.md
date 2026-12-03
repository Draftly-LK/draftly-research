# Draftly digital poster plan

Date: 12 October 2026. This is the content and design plan for the HTML poster.
The existing `draftly-one-slidder.pptx` remains the reference.

Build status: the user approved construction and the first HTML and
1920×1080 PNG are complete. See `index.html`, `draftly-digital-poster.png` and
`README.md`. The required figures appear on the static canvas; the optional
case-law and matter-agent figures are accessible in the
HTML's full-size viewer. They did not fit legibly on the single poster.
The fine internal labels of the required diagrams also benefit from that
viewer. All original media remain unchanged.

## 1. Purpose and central story

Create one poster with a software column on the left and a wider research
story on the right. The user's latest revision assigns roughly 32% of the
body width to software and 68% to research. Both answer the same question:
how can a lawyer keep the evidence needed for a matter in view?

The software follows documents into reviewed facts and a working draft. The
research asks whether retrieval finds every statutory provision a scenario
needs. Connect the halves through evidence, review and completeness.

Proposed title: **Draftly**

Proposed subtitle: **From scattered documents to evidence-linked legal work.**

Proposed opening sentence:

> Lawyers must verify facts across documents and find all the authorities a
> matter needs. Draftly brings that work into a reviewable workflow and tests
> the limits of statutory retrieval.

Audience: the visiting NUS academic team and other technical and non-technical
visitors at the UOM Research Project Showcase. They should
understand the problem in ten seconds, follow both stories in one minute, and
find the evaluation evidence without a spoken explanation.

## 2. Format and visual direction

Use a single HTML canvas with a compact shared header and two body columns.
The user's two-part instruction means two parts of the same
poster, rather than two separate slides.

The confirmed format is **16:9 landscape, 1920×1080 pixels**, matching the
user's preference and the organizer's recommendation. The earlier PowerPoint
is one portrait page, approximately A1 proportions; reuse its content
selectively and redesign the layout for a screen.

Use guizang Style A with the Indigo Porcelain preset: a light background,
serif display title, clear sans-serif body text and restrained mono labels.
Keep both halves in the same visual system. Separate them with spacing and a
fine vertical rule. Use blue for emphasis, rather than a different colour
palette for each half.

The main alternative is a Swiss grid, which would give the figures and
diagrams more visual weight. The editorial treatment is preferred for the
first draft because this poster needs a connected story as well as results.

Use a 136 px header, 18 px vertical margins, 20 px side margins and a 12 px
header-to-body gap. Remove the footer. This leaves 896 px for the stories,
102 px more than the previous layout. Keep the 32:68 software-to-research
width ratio and use the added height for larger diagrams. Match the corpus
and benchmark columns to their source aspect ratios, with 306 px figure
heights, then use a 440 px retrieval figure beside the results.
Target 350–430 visible words, including captions, contacts and essential
qualifications. Use the selected matter-pipeline and document-processing
images on the software side, the three selected figures on the research side,
and a small Hugging Face dataset badge. Remove duplicate explanatory
diagrams and prose to make room for those figures.
The detail in this plan is supporting material, not text to paste in full.

The software column contains the workflow, document-processing design and
shared takeaway. The research column has corpus and benchmark figures across
the upper row, then the retrieval figure beside the larger results panel.
The header carries the title, affiliation, contacts, NeurIPS workshop label
and logo, GitHub link, Hugging Face badge/link and the project-links QR. All content appears on one
1920×1080 canvas with no footer or scrolling.

## 3. Software half: from evidence to a working draft

### S1. The problem

Heading: **One matter. Many documents. Repeated checks.**

Visible copy:

> Deeds, plans and certificates scatter the facts of a matter across pages.
> Lawyers must compare values, resolve discrepancies and carry verified facts
> into a draft.

Use a small document-to-record diagram. Use generic document labels; avoid
an unverified claim about refusal rates, time savings or legal consequences.

### S2. The workflow

Heading: **Keep the source attached to the decision.**

Use the user's latest 3000×820 crop at
`images/01-synthetic-matter-pipeline.png` as the main software workflow visual.
It derives from `../presentation/assets/slide19-synthetic-matter-pipeline.png`
and retains the evidence path, matter chat, separate research view and
draft/preflight gate. The user removed the bottom status boxes; preserve that
crop and do not overwrite it during rebuilding. Keep the external
“Synthetic demo” label and candidate-review caption. The full-size viewer
notes retain the documented demo status.

The five core evidence-to-draft stages it supports are:

1. Open a matter and collect evidence.
2. Review proposed facts against their source pages.
3. Approve or correct the matter facts.
4. Run checks and resolve open findings.
5. Populate and review a working form draft.

Retain the image's candidate-review label, “lawyer verifies”. Its matter chat
uses matter state and its cited research view opens separately; the connecting
arrows must not imply that a single assistant automatically performs all
steps. Caption: **Synthetic matter workflow: review evidence, inspect findings
and stop at unresolved preflight blockers.**

Do not add a second diagram repeating these stages. Keep approval, export and
registration as later governed stages, without implying a completed
registration-ready export.

### S3. Document-processing design

The user removed the three feature statements, evidence-review screenshot and
the entire review/prototype explanation below the workflow. Do not restore
those blocks in the visible poster or figure viewer.

Use the previously selected `platform-document-processing-v1-pipeline.png`
below the main workflow. Keep the human-review stage and identify it as a
historical design reference. Its Neon/GCS labels belong to this diagram.

### S4. Public GitHub repository

Include the official black GitHub logo and a clickable label:
“Public project repository”. Show `github.com/Draftly-LK/draftly-research`
below it in the header. The repository's public status was checked on 12 October 2026.
The unchanged logo comes from GitHub's official brand package.

## 4. Research half: from a retrieval question to a measured finding

### R1. The research question

Heading: **A relevant provision can still leave an answer incomplete.**

Visible question:

> Does statutory structure help retrieve every indispensable provision for a
> Sri Lankan conveyancing scenario?

Keep this introduction to a short sentence. The three selected figures supply
the visual explanation, so an additional conceptual-bundle diagram is omitted.

### R2. Corpus and benchmark

Heading: **Start with the syllabus. Test on scenarios.**

Use the selected corpus and benchmark-construction figures to show this flow:

> Law College syllabus → legislation and amendments → section index and typed
> links → examination scenarios → proposed provision labels.

The figures already carry most of the counts. Use these as the source values
for captions or callouts without repeating them as a separate large table:

| Item | Poster value | Explanation |
| --- | --- | --- |
| Statutory sources | 52 + 60 | Principal enactments and amending Acts |
| Retrieval units | 4,557 | Sections in the frozen research corpus |
| Statutory graph | 6,346 | Typed links between sections |
| Scored benchmark | 50 / 40 | Questions across 40 matters |

Caption the evaluation split separately: **40 test questions in 32 matters**;
the remaining ten questions in eight matters were for development.

The longer construction story, for notes or linked material, starts with
16 examination papers and 667 atomic questions. The proposed benchmark labels
distinguish indispensable, supporting and background provisions and retain
verbatim excerpts. Three-attorney validation is planned and has not run.

Do not substitute the hosted library's counts for the frozen research corpus.

### R3. Method and metric

Heading: **Reward complete evidence bundles.**

Use `retrieval-evaluation-paperbanana-v3.png` as the main method visual.
It shows the seven independent systems, each producing its own ranking,
and scoring against the same proposed indispensable bundle. Preserve the
separate S1–S5, S6 and S7 branches; they are alternatives in an experiment.
The typed graph feeds S7's expansion stage.

Define C@20 in plain language:

> A question receives credit only when all its proposed indispensable sections
> appear in the first 20 results. Scores are averaged within matters, then
> across matters.

This is the offline research method. The documented hosted search index uses
lexical retrieval; the research schematic must not be presented as the
deployed architecture.

### R4. Results and interpretation

Heading: **Typed links did not demonstrate a completeness gain.**

The compact displayed heading is **No demonstrated gain from typed links.**
The confidence interval remains beside the scores. The user removed the
sentence about questions requiring four or more provisions from the final poster.
Its replacement takeaway is: “Complete legal support requires finding every
indispensable provision.” Place it below the interval, at the bottom of the results panel.

Reserve a results panel beside the retrieval diagram using these four main-test
C@20 values. A horizontal bar chart is preferred only if it fits without
shrinking the three selected figures; otherwise use four directly labelled
scores:

| System | C@20 |
| --- | ---: |
| BM25 | 28.1% |
| Hybrid rank fusion | 34.4% |
| Hierarchical retrieval | 37.5% |
| Hierarchical + typed expansion | 31.2% |

Use a zero-based axis, direct labels and the same colour family. Highlight the
structure-aware method by its label or outline. These are matter-macro
scores, not percentages of the 40 questions answered correctly.

Place this qualification beside the chart:

> Proposed labels; lawyer validation pending. Structure-aware minus hybrid:
> −3.1 percentage points, 95% interval [−15.6, +7.8].

Main finding:

> Typed expansion did not demonstrate a completeness gain over hybrid retrieval.

Interpretation:

> Finding related text is insufficient for a complete legal evidence bundle.
> Scenario-dependent relationships need further study.

If space permits, the supporting diagnostic is **2 of 114 missed
question–section occurrences reachable in one hop**. The 114 occurrences span
46 distinct section IDs; never call them 114 unique sections. This diagnostic
is optional because the chart and difficult-question finding carry the story.

## 5. Shared conclusion and next steps

Proposed closing line:

> Evidence must remain traceable, and completeness must be tested.

The final poster adds this explanation below it:

> A retrieved rule may depend on a definition or exception elsewhere. The
> study tests whether every required section is found together.

Number the research captions 1–3 to guide the reading order. Explain
matter-macro averaging beside the results: average within matters, then
across matters. These clarify the study without adding another dense figure.

Supporting sentence:

> Draftly connects reviewed matter facts to working drafts. Its retrieval
> study shows why complete statutory support remains a separate challenge.

Use two short next-step labels: **Lawyer validation** and **End-to-end workflow
evaluation**. If there is space, mention scenario-aware retrieval in the
research next step.

A header group identifies the accepted research paper at the NeurIPS 2026
GlobalSouthAI workshop, based on the project's recorded acceptance. Use the
unchanged official logo from the [NeurIPS media kit](https://neurips.cc/public/MediaKit)
beside the workshop-specific label. Keep it secondary to the research question
and result. It does not certify the product or validate the provisional labels.

The user first removed the dataset QR, then chose a single QR to a page with
all project resources, hosted on GitHub Pages. The final header labels it
“Explore Draftly” with “Website · paper / Code · datasets”. The 123 px QR
links to [the project hub](https://draftly-lk.github.io/draftly-research/).
It uses three pixels per module, including a four-module quiet zone. Keep the
Hugging Face badge linked directly to the public benchmark release below.

The hub adds a practical next step for visitors: read the paper, inspect both
public code repositories, or reuse the benchmark and its evaluation tools.
Its six links include the project website and the versioned Act source index.
Keep the benchmark's provisional-label qualification on the hub. Its deployment
uses the separate `showcase-links` branch; the poster stays a single canvas.

### Dataset release badge

Use the supplied `../presentation/assets/hugging-face-logo.png` beside this
visible copy:

> Dataset available on Hugging Face
> Provisional benchmark · lawyer validation pending

Link the badge to the versioned
[Draftly statutory retrieval dataset](https://huggingface.co/datasets/lanka-legal-nlp/draftly-statutory-retrieval/tree/v1.0-paper-provisional).
The dataset ID is `lanka-legal-nlp/draftly-statutory-retrieval`, and the release
tag is `v1.0-paper-provisional`. The public flag and tagged revision were
confirmed via the API; the paper and dataset release record describe the
release as provisional reference labels. Avoid implying lawyer validation or
Hugging Face sponsorship.

Place the badge in the top-right header. Use the supplied
transparent PNG as a small logo, preserving its proportions. It is a
user-requested platform logo, not an additional decorative emoji or diagram.
Package it as `images/01-hugging-face-logo.png` during the HTML build.

### Researcher details

Use the names and contacts recorded in the paper source:

| Researcher | Contact |
| --- | --- |
| Himath Dhanapala | `himathd.23@cse.mrt.ac.lk` |
| Lahiru Dilshan | `lahirud.23@cse.mrt.ac.lk` |
| Praveen de Silva | `praveend.23@cse.mrt.ac.lk` |
| Nisansa de Silva | `nisansadds@cse.mrt.ac.lk` |

Label **Supervisor: Dr. Nisansa de Silva**, as recorded on the final-report
title page. Include **Department of Computer Science & Engineering, Faculty of
Engineering, University of Moratuwa, Sri Lanka**. Place the researcher names
and affiliation near the title and keep all four contacts legible in the
header. Omit unrelated author or sponsor attribution.
Place the official CSE department logo beside the affiliation and enlarge the
Draftly mark while retaining the 136 px header. The department asset is served
by [the CSE website](https://cse.mrt.ac.lk/assets/logo/cse_logo.png).

## 6. Showcase requirements and delivery

The supplied organizer emails establish these requirements. Use the corrected
13 October schedule, which supersedes the original 1 November message.

| Requirement | Plan |
| --- | --- |
| Event | NUS Academic Visit to UOM: Research Project Showcase |
| Date and session | 13 October 2026, 9:00 AM–12:00 PM |
| Setup | Arrive at 8:30 AM, GTN Lab, Department of CSE |
| Upload deadline | 12 October 2026, 6:00 PM, Sri Lanka time |
| Format | Digital display; 1920×1080, 16:9 landscape |
| Required content | Title, researcher names/contacts, department/faculty, problem, method, findings and QR code |
| Review | Send the finished draft to the supervisor for feedback before the event |
| Venue copies | Poster file on USB plus an email or cloud backup |
| Optional demo | Bring own laptop, charger and required adapters |

Submission form supplied by the organizer:
[Poster upload form](https://forms.gle/pGt9ALeHGfjraDhV9).
The form's accepted file types and any upload limits have not been inspected.

For delivery after the HTML draft, prioritize a standalone 1920×1080 PNG
for easy display and repository sharing, with a PDF backup if accepted.
Keep the offline HTML and local assets as the editable source. Test the
flattened export to ensure all text and diagrams remain readable. The plan
does not send email, upload the poster or arrange backup storage.

## 7. Assets and sources

### Selected research figures

Include all three files requested by the user, in this narrative order:

| Order | Exact source | Poster caption |
| --- | --- | --- |
| 1 | `../research-paper/figures/syllabus-guided-corpus-paperbanana-v3.png` | Syllabus-guided corpus: legislation becomes a section index and typed graph. |
| 2 | `../research-paper/figures/benchmark-construction.svg` | Examination scenarios become proposed provision bundles; human legal validation remains pending. |
| 3 | `../research-paper/figures/retrieval-evaluation-paperbanana-v3.png` | Seven independent retrieval systems are tested for complete-bundle recall. |

The first PNG is the user's Image #1; the second PNG is Image #2. Keep the
benchmark SVG as vector artwork. The SVG's dashed human-validation panel and
pending label must remain visible, as must the provisional-label note in the
retrieval figure. Structural checks in the corpus figure do not establish
legal indispensability.

Research-side arrangement: corpus and benchmark construction across the
upper row, with the retrieval evaluation figure and results panel beside each
other below. Put the short research question above.
Match the top figures' containing panels, preserving each asset's aspect ratio.
Use `object-fit: contain`, without cropping text or stretching the images.
The navy, pale blue and gold in the figures remain intact within the poster's
Indigo Porcelain frame.

These are detailed figures, especially the benchmark SVG. Check their internal
labels at the actual 1920×1080 display size before accepting this arrangement.
Cut surrounding prose and increase figure space first. If the full figures
remain too small, revise the research-side arrangement or prepare faithful
poster-sized versions while retaining the selected originals. Do not silently
remove stages, labels or qualifications. Optional full-size viewing in HTML
can supplement the poster, but the exported poster must remain self-explanatory.

For the HTML package, copy the selected files into `images/` as
`01-syllabus-guided-corpus.png`, `01-benchmark-construction.svg` and
`01-retrieval-evaluation.png`. Originals remain unchanged. Asset copying and
HTML placement happen in the build stage; this update records the selection.

### Other sources

#### Optional software diagrams

The user selected two additional software figures, with different priorities:

| Priority | Source | Placement and caption |
| --- | --- | --- |
| Included in the revised canvas | `../figures/platform-document-processing-v1-pipeline.png` | Software half, after the main workflow: “Document-processing pipeline: OCR, page handling, extraction and human review.” |
| Lowest priority, very optional | `../figures/platform-matter-agent-service-architecture.png` | Small secondary architecture panel only if legible: “Matter assistant: controlled service calls, human decisions and recorded state.” |

The document-processing image must preserve uncertain-page handling and the
human-review boundary. Its multilingual OCR note concerns the engines tested
by the project, rather than a claim about all available OCR engines. The
matter-agent image must retain explicit confirmation, human-only actions,
abstention and the reserved/unimplemented legal-research port. Do not imply
that this agent currently performs global legal research.

Both figures include Neon Postgres and Google Cloud Storage labels. The later
hosted-demo record instead describes self-hosted PostgreSQL, a VPS source-file
volume and stub extraction. Treat these images as component architecture
snapshots, not proof of the current hosted deployment. Check their source
records before choosing the final status captions; preserve the originals and
do not silently relabel their infrastructure.

If included, package the files as `images/01-document-processing.png` and
`images/01-matter-agent-architecture.png`. Preserve their aspect ratios and
avoid crops that remove decision boundaries or storage qualifications.

#### Optional case-law diagram

Optional visual, requested only if space permits:
`../presentation/case-law/Draftly-Case-Law-Retrieval-PaperBanana-v3.png`.
Caption: **Case-law retrieval pilot: finding analogous conveyancing cases.**

Place it as a secondary research panel only after the three required research
figures, the statutory results, the software workflow and required header fit
legibly. It is the first visual to omit if the poster becomes crowded. Do not
reduce essential figures or contact text to make room for it.

Preserve the separate lexical, case-graph and dense branches, RRF fusion,
corroboration gate and both output states. Retain the pilot qualification:
**20-query pilot; different corpus snapshots; LLM proxy judgements; dense
inactive.** The 14/20 and 10/20 figures describe different snapshots and must
not be presented as a controlled improvement or lawyer-validated accuracy.
Keep this pilot distinct from the statutory benchmark and the hosted software.
If included, copy it as `images/01-case-law-retrieval.png` during the HTML build;
keep the original unchanged.

#### Space priorities

The selected main workflow, three statutory research figures, findings,
researcher details, Hugging Face badge/link and project-links QR remain required. Include optional
figures only after those fit at readable sizes. Allocate optional software
figures to the software half and the case-law figure to the research half;
do not pack all of them into a miniature diagram gallery.

If space is tight, omit the matter-agent architecture first. The document
pipeline and case-law pilot are also optional and are included only where their
respective half has room. The user removed the prototype screenshot from this revision. Full-size linked views can
supplement the HTML without forcing every optional visual onto the export.

| Need | Local source | Treatment |
| --- | --- | --- |
| Earlier poster | `draftly-one-slidder.pptx` | Reference for identity, content and portrait proportions |
| Product and deployment account | `../current-platform-system.md` | Dated snapshot; recheck material status |
| Software workflow image | `../presentation/assets/slide19-synthetic-matter-pipeline.png` | Required workflow visual; retain synthetic demo status and blocker gate |
| Dataset badge | `../presentation/assets/hugging-face-logo.png` | Required small logo and clickable public provisional-release caption |
| Dataset release record | `../research-paper/dataset-release-plan.md` | Public release, version and pending lawyer-validation status |
| Optional case-law visual | `../presentation/case-law/Draftly-Case-Law-Retrieval-PaperBanana-v3.png` | Include only if space permits, with all proxy-pilot qualifications |
| Optional document-processing visual | `../figures/platform-document-processing-v1-pipeline.png` | Software component snapshot, if space permits; verify status caption |
| Very optional matter-agent visual | `../figures/platform-matter-agent-service-architecture.png` | Lowest priority; preserve human-only and unavailable-research boundaries |
| Draft-field view | Current application with synthetic data | Capture after selecting the exact slot and privacy treatment |
| Research paper | `../research-paper/neurips_2026.tex` | Question, method, findings and limitations |
| Counts | `../research-paper/paper-numbers.tex` | Frozen corpus, benchmark and split |
| Main results | `../research-paper/tables/main.tex` | Redraw four values as a compact chart |
| Research diagrams | Three exact files listed above | Include the user-selected corpus, benchmark and retrieval figures |
| Evidence corrections | `../final-report-review-2026-10-09.md` | Units, implementation gaps and comparison limitations |

The old poster's solution and human-review framing are useful. Replace its
long feature list with the two stories above. Replace “Drafts you can trust”
with the more specific evidence and completeness conclusion. Rephrase export
steps to reflect the documented registration-ready export boundary.

## 8. Editorial exclusions

Keep the main research narrative on the accepted statutory-retrieval study.
The selected case-law retrieval figure may appear as a secondary pilot panel
if space permits. Case-law extraction, multilingual OCR experiments, query
rewriting and the larger target pipeline can live in linked material. These
are separate studies or development paths; keep their results distinct from
the main statutory experiment.

Avoid a seven-system metrics table, full infrastructure diagram, long feature
inventory, unsupported efficiency claims or a paired enrichment improvement
claim. The recorded enriched and unmodified subsets were different questions.
The poster should explain the negative finding without presenting the highest
point estimate as a statistically established winner.

## 9. HTML build and review sequence

1. Use the confirmed 1920×1080 landscape canvas and compact researcher/resource header.
2. Use the selected synthetic matter pipeline and historical document-processing
   design. Include the public GitHub link and official logo.
3. Trim the visible copy to the word budget while retaining the result caption.
4. Build `index.html` using the guizang editorial template and Indigo Porcelain
   variables. Adapt its comparison layout to the single poster canvas.
5. Store screenshots, the three selected research figures, the matter pipeline
   and the Hugging Face logo in `images/`, with the animation fallback in
   `assets/`. Copy the pipeline as `01-synthetic-matter-pipeline.png`.
   Keep the benchmark asset as SVG; build the compact results strip with HTML/SVG.
6. Make the complete poster visible on initial load and in print/export mode.
   Presenter controls and animations must not hide content or enter the export.
7. Use the stable slide ID `draftly-software-research-poster`. If presenter
   mode is retained, supply matching notes; speaking time is unspecified and
   automatic advancement is off.
8. Inspect the whole canvas and each visual at the intended display size.
   Check caption legibility, column balance, screenshot cropping, source paths
   and overflow. Include optional case-law and document-processing figures only
   if this check passes without shrinking essential content; the matter-agent
   architecture has lowest priority. Run the relevant guizang runtime validators if retaining its
   presentation runtime.
9. Review the story, factual captions and privacy before producing the PNG
   and backup PDF. Obtain supervisor feedback and prepare the submission and
   venue copies within the organizer's deadline.

The implemented draft follows this plan with the space choices recorded above.
Supervisor feedback and event submission remain separate next steps; no email
or event upload has been sent. The links page was published with the user's
GitHub Pages authorization.
