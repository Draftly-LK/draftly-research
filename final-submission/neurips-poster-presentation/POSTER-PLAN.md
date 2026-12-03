# GlobalSouthAI 2026 poster: full story and content plan

Status: two-column poster revision built, 15 November 2026. No upload made. Text under "Poster copy" is proposed visible text;
placement notes, sources and review instructions stay off the poster.

## Current user revisions

The latest design centers the title/subtitle/authors, with UoM and CSE at top
left and NeurIPS at top right. The event line, opening takeaway strip and footer
text/separator are removed. A 46 mm resource QR remains at the lower right.
The full table uses a neutral cell grid with per-metric maxima in bold.
Hierarchical Act-to-section is moved to the final row and subtly highlighted;
its values and all other numerical cells are unchanged. Panel 6 is now
"Research takeaways and next steps." Native yellow decoration is removed;
original source-figure colors are preserved. These choices supersede older
header, opening-takeaway and footer descriptions below. All exports are refreshed.

## Earlier content additions

The header is now two columns: title/authors on the left and UoM, CSE and
NeurIPS logos grouped at top right. Fig. 2 is the supplied benchmark-construction
SVG, inside the left column; the corpus and retrieval images are Figs. 1 and 3.
The benchmark caption preserves the pending status and distinguishes its
schematic validation panel from the intended three independent attorney ratings.
The results table includes the whole paper table: seven metrics and seven
systems, populated directly from tables/main.tex. C@20 remains highlighted.
Main body stays two columns. Redundant text and counts were removed to fit.

## Latest design revision

The reference review is recorded in POSTER-REVIEW.md. The current poster uses
six numbered panels in two columns, with a qualified takeaway below the title.
Left: problem plus metric; corpus plus supplied figure; benchmark and label
status. Right: method plus supplied figure; results plus uncertainty; diagnosis,
limitations and next steps. This supersedes the eight-section arrangement and
all older horizontal-band placements below. Both figures remain inside columns.

The white, editorial design takes structural cues from references 05 and 07,
with result emphasis from 01, 02 and 10. It retains original Draftly content and
assets. Main body is 20 pt; section headings are 32 pt. The title question is
55 pt and subtitle 39 pt. Readable source: poster-layout.html; build-poster.py
embeds assets. HTML, PDF and PNG have been refreshed and visually reviewed.

## Earlier layout decision

The user requested two continuous body columns. This supersedes the earlier
horizontal-band placements below. Both supplied research figures stay entirely
inside their own columns. The header and resource footer span the canvas.

| Left column | Right column |
| --- | --- |
| Problem and motivating example | Seven-retriever comparison and supplied retrieval image |
| Complete-recall definition | Seven-system table and paired uncertainty |
| Corpus counts and supplied corpus image | One-hop error diagnosis |
| Benchmark construction and provisional-label status | Limitations and next steps |

`poster.html` embeds the original user-supplied PNGs. `build-poster.py` rebuilds
the source and asset manifest. Body text is 20 pt; headings remain 34 pt.
The title uses 55 pt for the question and 42 pt for its subtitle. Natural content
flow replaces fixed-height bands. The 61 by 85 cm canvas is retained.

Ten portrait reference PDFs, original sources, a comparison image and local
browsable gallery are in `poster-references/`. The set has one NeurIPS 2025
workshop poster and nine posters from an ICML 2026 workshop gallery. References
05 and 07 are the strongest structural comparisons for the two-column choice.

## 1. The story visitors should leave with

A legal retrieval system can find relevant sections and still miss a provision
needed to answer the question. We therefore test whether statutory structure
helps retrieve the entire indispensable bundle. On this small Sri Lankan
benchmark, the tested explicit-edge graph does not demonstrate a gain over
hybrid retrieval. Most missed indispensable sections are not reachable in one
hop from the retrieved seeds. The benchmark and results remain provisional
until attorney validation.

The narrative follows a question: What counts as complete legal support?
Then it introduces the resource, the experiment, the result and its explanation.
The contribution is the corpus, benchmark and completeness-focused evaluation,
including an informative negative result. Do not frame it as a deployed legal
advisor or as evidence that all statutory graphs fail.

## 2. Format and visual hierarchy

The user confirmed Sydney, GlobalSouthAI event session, not the Affinity Joint
Poster Session. Use 61 cm wide by 85 cm high, portrait, following the published
workshop dimensions unless GlobalSouthAI supplies an event-specific exception.

Source: [NeurIPS 2026 poster instructions](https://neurips.cc/Conferences/2026/PosterInstructions),
checked 15 November 2026. GlobalSouthAI is an affinity event. The Sydney joint
affinity session's larger-size exception is not assumed for this session.

The supplied PowerPoint has one 91.44 by 60.96 cm landscape slide. Use its
font-size and alignment guidance on the portrait canvas. Do not scale the
landscape slide down to fit. The accompanying screenshot is a virtual-poster
example. Neither file establishes an exception to the current print dimensions.

| Element | Starting physical size | Decision |
| --- | --- | --- |
| Accepted title | 55 pt | Aim for two lines; assess fit before changing |
| Main takeaway | 34 pt | Maximum two or three lines |
| Section headings | 34 pt | Same size across sections |
| Optional descriptors | 21 pt | Short supporting text |
| References | 14 pt | Small source block |
| Body text | 21 pt proposed | Design choice, not an extracted instruction |
| Authors | 21 pt proposed | Check full author-line fit |
| Figure captions | 18 pt proposed | Check at final print size |

The template explicitly recommends yellow-guide alignment, three columns and
consistent horizontal spacing. Adapt that alignment discipline to two columns
and full-width figure bands on the narrower portrait canvas. Use white,
dark text, blue and restrained gold. Preserve approved asset colors until
figure review establishes whether changes are needed.

Use the portrait scaffold as the starting point. The layout below is a proposed
reading order, not a claim that the content already fits. Full-width figures
avoid shrinking detailed research diagrams into narrow columns.

| Reading order | Placement | Content | Approximate copy budget |
| --- | --- | --- | --- |
| A | Full-width header | Title, authors, affiliation, takeaway | 45 words excluding title |
| B | Two columns | Problem and complete-recall definition | 105 words |
| C | Full-width resource band | Corpus figure and benchmark text | 120 words |
| D | Full-width method band | Retrieval figure and experiment text | 115 words |
| E | Full-width results band | Seven-system comparison and uncertainty | 90 words plus table |
| F | Two columns | Error explanation and limitations/next steps | 125 words |
| G | Compact footer | Resources, selected references, QR | 35 words |

Aim for approximately 550 to 650 visible narrative words, excluding title,
authors, table cells, references and words inside the figures. Trim repeated
figure explanations first if the physical-size render is crowded.

## 3. Header and opening takeaway

Keep the accepted title verbatim:

> Does Statutory Structure Help? Retrieving Every Indispensable Provision for Sri Lankan Conveyancing Scenarios

Proposed author line follows the user-supplied NeurIPS metadata:

> Himath Dhanapala · Praveen De Silva · Lahiru Dilshan · Nisansa de Silva

The local LaTeX instead lists Himath, Lahiru, Praveen, Nisansa and uses
"Praveen de Silva". Resolve order and capitalization before the final export;
do not silently change the paper or treat this draft line as approved.

Affiliation:

> Department of Computer Science & Engineering  
> University of Moratuwa, Sri Lanka

Event label:

> GlobalSouthAI · NeurIPS 2026 Affinity Event

Poster copy, main takeaway:

> Complete legal support requires every indispensable provision. Against
> provisional labels in this test, the statutory graph did not demonstrate
> a complete-recall gain over hybrid retrieval.

Place the provisional-label note near the result as well as in the limitations.
A visitor should understand the scope without reading the footer.

## 4. Panel B: Why relevance is not enough

Section heading: "One missing provision can leave an answer incomplete"

Poster copy:

> A conveyancing scenario can turn on several statutory provisions at once.
> The paper's motivating example asks whether a notary may attest a deed
> outside their judicial zone. The relevant bundle spans territorial authority,
> responsibilities when two notaries participate, and requirements for valid
> notarial execution. Retrieving only part of that bundle can produce an answer
> that looks grounded but is incomplete.
>
> We ask whether Act hierarchy and typed statutory relationships help retrieve
> every indispensable section for Sri Lankan conveyancing scenarios.

Keep this as a research motivation, not a legal answer. Do not add a specific
legal conclusion or new section citations. Use no private client examples.

Adjacent section heading: "Score the complete bundle"

Poster copy:

> Complete-indispensable recall, C@20, gives a question credit only if every
> proposed indispensable section appears in the first 20 retrieved sections.
> Partial coverage receives no complete-recall credit. We first average question
> scores within each matter, then average across matters.

Metric notation:

`C@20(q) = 1 if G(q) is a subset of Top20(q); otherwise 0.`

Define `G(q)` as the proposed indispensable section set. This is the
per-question indicator; distinguish it from the matter-averaged reported score.
The metric tolerates extra retrieved sections and is not exact equality of sets.
Use the plain-language definition if the notation crowds the layout.

## 5. Panel C: Build the resource before testing the graph

Section heading: "A Sri Lankan corpus and scenario benchmark"

Poster copy:

> Law College conveyancing course tables guide the selection of 52 principal
> enactments. Together with 60 amending Acts, the frozen corpus contains 4,557
> sections and 6,346 typed edges. Sections are the retrieval and scoring unit.
> Amending Acts remain separate source documents. The graph links definitions,
> exceptions, qualifications, procedural requirements, cross-references and
> amendments; these relations are heuristically typed and structurally checked.
>
> Sixteen examination papers supply the scenario questions. A research agent
> proposes indispensable, supporting and background provisions, with statutory
> excerpts; a second agent checks the proposed annotations. The scored benchmark
> contains 50 statute-only questions in 40 matters. Development uses 10 questions
> in eight matters; testing uses 40 questions in 32 matters. Shared fact patterns
> remain together across the split.

Figure 1, preferred asset:

`final-submission/research-paper/figures/syllabus-guided-corpus-paper-ready.png`

Caption:

> Syllabus-guided corpus construction produces a section index and a typed
> statutory graph. Structural checks do not establish legal indispensability.

Use a full-width shallow band if the final labels remain readable. The image
also contains 17,854 sub-section provisions; these are not the scoring unit.
Its count must not replace the 4,557-section denominator.

## 6. Panel D: The controlled retrieval comparison

Section heading: "Does explicit statutory structure improve completeness?"

Poster copy:

> Seven retrievers receive the same scenario query and frozen section corpus.
> The comparison includes lexical retrieval, dense retrieval, hybrid reciprocal
> rank fusion, a hybrid cross-encoder, hierarchical Act-to-section retrieval
> and a structure-aware retriever.
>
> The structure-aware system starts with hybrid ranking, routes to Acts,
> retrieves seed sections, expands along typed edges, filters by the scenario
> date and reranks. Each system returns its own ranked section list for
> comparison with the separately annotated provisional reference bundle.
>
> Hyperparameters are selected on development matters. Test scores and paired
> differences use matter-level averaging and 2,000 bootstrap resamples.

Figure 2, preferred asset:

`final-submission/research-paper/figures/retrieval-evaluation-paper-ready.svg`

PDF and PNG siblings are available. The inspected PNG shows the method families,
independent outputs and separate proposed-label input to the metric.

The annotation verifier also checks omissions along corpus edges. Separate
metric inputs do not imply that annotation was independent of graph evidence.

Caption:

> Each retriever is evaluated independently against the proposed indispensable
> bundle. Typed-graph expansion is used only by the structure-aware system.

Prefer this compact vector figure over the larger PaperBanana v3 if its labels
are clearer at the chosen physical size. Do not present S1 through S7 as one
sequential pipeline. Keep all expansion and scoring connections correct.

## 7. Panel E: The answer to the research question

Section heading: "No demonstrated complete-recall gain"

Poster copy:

> Hierarchical retrieval has the highest observed C@20 in this test. The
> structure-aware system scores 0.312, compared with 0.344 for hybrid fusion.
> Its paired difference from hybrid is -0.031, with a 95% matter-bootstrap
> interval of [-0.156, +0.078]. The interval includes zero.
>
> These results do not demonstrate a complete-recall gain from the tested
> routing and explicit-edge system over hybrid retrieval. They do not establish
> that the systems are equivalent.

Results table, copied from `final-submission/research-paper/tables/main.tex`:

| System | R@20 | C@20 |
| --- | ---: | ---: |
| BM25 | 0.491 | 0.281 |
| Field-weighted BM25 | 0.482 | 0.281 |
| Dense retrieval | 0.379 | 0.188 |
| Hybrid BM25F + dense (RRF) | 0.546 | 0.344 |
| Hybrid + cross-encoder | 0.413 | 0.234 |
| Hierarchical Act-to-section | 0.496 | 0.375 |
| Hierarchical + typed expansion | 0.480 | 0.312 |

Caption:

> Test split: 40 questions in 32 matters. Matter-averaged scores against
> provisional labels. R@20 measures the share of indispensable sections found;
> C@20 requires all of them.

Emphasize the hybrid, hierarchical and structure-aware rows without suggesting
statistical separation. Make C@20 the dominant column and R@20 secondary.
Show the paired confidence interval beneath the table, not as decorative error
bars on unmatched statistics. Retain the paper's reported -0.031 difference;
do not recompute it by subtracting rounded table entries.

## 8. Panel F: Explain the result and its limits

Section heading: "Most missing dependencies were outside one-hop reach"

Poster copy:

> Of the 114 indispensable sections missed by the structure-aware system at
> rank 20, only two were reachable by a single typed edge from any retrieved
> seed. The graph is dominated by definition edges: 3,780 of 6,346 edges.
> The tested explicit links therefore leave most proposed dependencies without
> a one-hop path from the seeds.
>
> This diagnosis motivates richer legal relations and better seed retrieval;
> those alternatives remain untested here.

Callout:

> 2 of 114 misses reachable in one hop from retrieved seeds.

Do not depict this as a controlled ablation proving that edge coverage alone
caused the result. Do not label 114 as distinct missed sections across the whole
corpus; it is the paper's aggregate missed-section count.

Adjacent section heading: "Provisional evidence, next: attorney validation"

Poster copy:

> All scores use agent-produced proposed labels. Three independent attorneys
> have not yet validated them; review may change the indispensable sets and
> system rankings. The test is small and covers statute-only questions in a
> frozen corpus. Temporal filtering uses insertion years rather than full
> version histories. Answer generation is not evaluated.
>
> Next, obtain independent attorney ratings and remeasure against validated
> labels. Richer relations, legal-domain retrievers and case-law questions
> remain future work.

Closing line:

> Evaluate complete legal support in the jurisdiction where the system will
> be used, and keep legal validation separate from automated agreement.

This closing line is an author takeaway motivated by the study, not a claim of
measured transfer to other jurisdictions.

## 9. Footer, references and resource access

Proposed visible footer copy:

> Paper, evaluation code and provisional benchmark  
> Agent-produced reference labels; attorney validation pending.

QR target proposal: the existing project resource hub at
`https://draftly-lk.github.io/draftly-research/`. Keep a short printed URL
beside it. The direct paper destination supplied by the user is
`https://openreview.net/forum?id=OEcYX02jD9`.
Verify destinations again when generating the final artifacts.

Use the existing University/CSE and NeurIPS marks if their local source and
usage permissions are established. Keep logos secondary to title and results.
Do not invent a GlobalSouthAI mark or add software screenshots to this poster.

Reserve up to two selected references, exported from the paper bibliography:
`cormack2009rrf` for reciprocal rank fusion and `lee2025koblex` for
complete-set retrieval context. Insert their citation markers in the method
and metric text if retained. Full bibliography is available through the paper.
Verify reference text and destinations before final export.

## 10. Asset selection and omissions

| Asset under final-submission/research-paper/figures | Planned use | Condition |
| --- | --- | --- |
| syllabus-guided-corpus-paper-ready.png | Figure 1, full-width corpus band | Default; retain count and structural-check scope |
| retrieval-evaluation-paper-ready.svg | Figure 2, full-width method band | Default; verify vector rendering |
| retrieval-evaluation-paper-ready.png | Figure 2 fallback | Inspected; check resolution at print size |
| syllabus-guided-corpus-paperbanana-v3.png | Corpus alternative | Use only if it reads better in the same slot |
| retrieval-evaluation-paperbanana-v3.png | Retrieval alternative | Use only if it reads better in the same slot |
| benchmark-construction.svg | Optional benchmark figure | Correct validation panel before reuse |
| complete_at_k.pdf | Optional result visual | Inspect plotted run and numbers before selection |
| ablations.pdf | Optional discussion material | Inspect source/run; omit if it crowds the main result |
| gold-sunburst.pdf | Optional supporting material | Lower priority than results and uncertainty |
| architecture.svg and corpus-retrieval.svg | Alternate method assets | Avoid repeating the selected retrieval figure |

The inspected benchmark preview shows two legal annotators followed by a third
adjudicator. The paper describes three independent attorney ratings with
two-of-three agreement. Its pending-validation label is correct, but the
depicted review sequence needs correction before using it on the poster.
Do not copy that sequence into the visible narrative.

Default choice is two paper-derived figures plus the main results table.
Do not force all available assets onto the canvas. Original assets remain
unchanged; any crop or corrected derivative receives a separate filename and
provenance record.

The earlier showcase poster omitted the "no system completes a four-or-more
section question" sentence at the user's request. Keep it out of this draft;
the main comparison and one-hop diagnosis carry the result.

## 11. Source map and audit checklist

All file paths below are relative to the repository root.

| Poster component | Source of truth |
| --- | --- |
| Accepted title and affiliation | final-submission/research-paper/neurips_2026.tex, title/author block |
| Draft author order | User-supplied NeurIPS metadata; discrepancy unresolved |
| Motivation and contribution | final-submission/research-paper/neurips_2026.tex, Introduction |
| Corpus counts | final-submission/research-paper/paper-numbers.tex and Corpus and benchmark |
| Benchmark, split and annotation roles | final-submission/research-paper/neurips_2026.tex, Corpus and benchmark |
| Retrieval sequence and seven systems | final-submission/research-paper/neurips_2026.tex, Retrieval systems |
| C@20 definition and averaging | final-submission/research-paper/neurips_2026.tex, Results/Metrics |
| Test comparison | final-submission/research-paper/tables/main.tex |
| Paired difference and interval | final-submission/research-paper/paper-numbers.tex and tables/main-ci.tex |
| Missed dependencies and definition count | final-submission/research-paper/neurips_2026.tex, Ablations and errors |
| Legal-review status and limitations | final-submission/research-paper/neurips_2026.tex, Limitations and benchmark appendix |
| Future work | final-submission/research-paper/neurips_2026.tex, Conclusion and future work |
| Selected references | final-submission/research-paper/references.bib |
| Public paper snapshot | final-submission/research-paper/draftly-globalsouthai-2026-workshop-paper.pdf |

Before rendering, audit every proposed numerical, methodological and scope
claim against these sources with a fresh reviewer as required by the poster
skill. Record the review in `CLAIM-EVIDENCE.md`. Planning is not legal review.

## 12. Build and delivery sequence

1. Audit this content plan against the paper. Resolve substantive mismatches;
   retain the author-line question as an explicit pre-export decision.
2. Review the content and selected figures before building the poster, following
   the poster skill's content checkpoint.
3. Build the portrait HTML draft with physical font sizes. Check title fit,
   body density and internal figure labels at full print size.
4. Measure layout, render preview images, review visually and fix any clipping.
   Use the poster skill's asset-provenance, style and layout gates.
5. Obtain the fresh final artifact audit after the gates pass.
6. Export a verified one-page 61 by 85 cm PDF. Produce a digital poster image
   and thumbnail using the actual poster-upload page's requirements.
7. Verify fonts, dimensions, readable captions, figure fidelity, QR decoding,
   resource links and absence of placeholder or unsupported claims.

The optional author-slide PDF on the metadata page is a separate deliverable.
No external upload, printing order or publication has been performed.

The poster skill helpers resolve under
`C:/Users/asus/.codex/skills/paper-poster-html/`; the project-local skill folder
contains instructions only. All dimensions and typography here remain subject
to an actual rendered layout check before a print-ready claim.
