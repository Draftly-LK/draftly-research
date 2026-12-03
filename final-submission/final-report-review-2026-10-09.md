# Final report review, 9 October 2026

Pagination update: the final PDF is now 19 pages in total, with the 12 pt
body and all figures and tables retained. Finding 1 is resolved. Other
content findings remain open. Line locations and hashes below describe the
earlier source snapshot, before this pagination revision.

The original review found a page-limit breach, a citation-gate algorithm that
differs from the implementation, and components missing from or described
using an older system state. The main retrieval results agree with the saved
experiment results. The pagination build has no overfull boxes or undefined
references; minor font-size substitution and bibliography spacing warnings
remain, with the rendered output checked.

## Scope and evidence

- Reviewed `Template for Final Report.docx`, `final-report.tex` and the existing
  `final-report.pdf`, including a visual overview of all 23 pages and closer
  inspection of selected figures.
- Compared the report with the current research paper, saved evaluation data,
  presentation text, presentation PDFs, and the platform working tree at
  commit `a87e356`. The research checkout was at `12f40a28`.
- Checked platform source code, configuration and the dated September test
  completion report. Existing local changes in both repositories were preserved.
- Did not inspect production configuration, rerun the full platform suites,
  conduct legal validation, or perform a complete external bibliography audit.
  Code availability is not proof that a provider is enabled on the hosted app.
- The numerical audit is saved separately under
  `report-review-2026-10-09/`. It is a same-family, provisional evidence review.

## Findings to fix first

### 1. Resolved: the reviewed PDF had 23 pages against a maximum of 20

The template says 15–20 pages without the appendix section. The PDF contains
one cover page, one abstract page, one contents page and 20 Arabic-numbered
pages, including references. It contains no appendix. Numbering the body from
one does not reduce the PDF's total page count. The template does not expressly
exclude front matter or references from its limit.

Reduce the complete PDF to 20 pages unless the course has separately allowed
front matter to be excluded. Physical page 21, numbered 18, contains only
about 60 words. Reflowing the conclusion and reducing diagram whitespace will
recover space without shrinking the 12 pt body text. Figure placement using
`[H]` throughout contributes to the fragmented flow.

Locations: [document setup](<D:/projects/Draftly-Project/draftly-research/final-submission/final-report.tex:1>),
[forced break before references](<D:/projects/Draftly-Project/draftly-research/final-submission/final-report.tex:412>).

### 2. The citation-gate pseudocode does not describe the backend

The filter in Fig. 10 uses `all(id in Allowed for id in c.citations)`.
For an empty citation list, `all(...)` is true, so the published algorithm
retains an uncited claim. It also rejects an entire claim if just one citation
is unknown.

The implemented `grounded_claims` function instead removes unknown citation
identifiers and keeps a claim only if its text and remaining citation list
are both nonempty. The surrounding report text also incorrectly says claims
with any outside citation are rejected.

An isolated execution of the existing function confirmed the difference:

| Citation list | Report pseudocode retains claim | Backend retains claim |
| --- | --- | --- |
| Empty | Yes | No |
| Valid identifier | Yes | Yes |
| Valid and unknown identifiers | No | Yes, with only the valid identifier |
| Unknown identifier only | No | No |

Rewrite Fig. 10 and its explanation to describe filtering identifiers,
requiring a nonempty result, and then retaining the claim. This review does
not establish that filtering identifiers proves support for the claim's text.

Locations: [report explanation](<D:/projects/Draftly-Project/draftly-research/final-submission/final-report.tex:205>),
[Fig. 10](<D:/projects/Draftly-Project/draftly-research/final-submission/final-report.tex:294>),
[actual composer](<D:/projects/Draftly-Project/draftly-platform/backend/src/modules/research/infrastructure/retrieval/composer.py:66>).

### 3. Document processing is described mainly as a design despite an implemented V1 path

The report calls OCR, orientation correction, grouping and field extraction a
designed pipeline, with Laya as the classification candidate. The platform
now has `V1DocumentPipeline`, a real Google Vision adapter, Gemini
classification and extraction, and a `vision-stub` route for deterministic
local execution. The composition root wires these providers.

Separate three facts in the report: what code is implemented, what provider
the dated hosted configuration enables, and what has been evaluated on real
documents. The available code supports a stronger implementation account,
but it does not supply a field-accuracy result or prove live deployment.

The storage description also needs reconciliation. The report names MinIO
as the planned next service; current source-file storage supports filesystem
and GCS, with approval gates for GCS. Describe the implemented GCS adapter,
and retain MinIO as a future proposal only if that remains the team's plan.

Locations: [report processing description](<D:/projects/Draftly-Project/draftly-research/final-submission/final-report.tex:213>),
[storage and deployment description](<D:/projects/Draftly-Project/draftly-research/final-submission/final-report.tex:135>),
[V1 provider wiring](<D:/projects/Draftly-Project/draftly-platform/backend/src/bootstrap.py:842>),
[pipeline](<D:/projects/Draftly-Project/draftly-platform/backend/src/modules/document/application/v1_pipeline.py:113>),
[storage wiring](<D:/projects/Draftly-Project/draftly-platform/backend/src/bootstrap.py:714>).

### 4. Similar-case retrieval and the Matter Agent are underreported

The report describes case-law rule extraction but provides no substantive
account of the separate similar-case retrieval method or its pilot. The
presentation gives this its own slide, including lexical and graph paths,
14/20 initial proxy judgements and 10/20 after a corpus rebaseline. These are
different snapshots and must not be presented as a controlled improvement.
The current platform also exposes statutes, cases and combined research
source options.

The Matter Agent is absent from the implementation account despite its
prominence in the presentation and its implemented conversation, worker and
tool code. Explain its matter-scoped reads, allowed writes, confirmation
boundary, and unavailable tools. Direct legal research is not wired into
its tool registry; the separate research view is a distinct route.

Add compact subsections covering these two components and their actual
limitations. Otherwise the final report leaves out substantial project work
and cannot explain important parts of the demonstration.

Locations: [case-law subsection](<D:/projects/Draftly-Project/draftly-research/final-submission/final-report.tex:208>),
[implementation account](<D:/projects/Draftly-Project/draftly-research/final-submission/final-report.tex:229>),
[agent tool wiring](<D:/projects/Draftly-Project/draftly-platform/backend/src/bootstrap.py:392>),
[unimplemented agent tools](<D:/projects/Draftly-Project/draftly-platform/backend/src/modules/matter_agent/application/tools.py:113>),
[research source options](<D:/projects/Draftly-Project/draftly-platform/frontend/src/components/assistant/research-screen.tsx:183>).

### 5. Organisation isolation does not match the current ownership model

The report repeatedly describes organisation isolation. Current matter rows
carry `user_id`, repository queries filter by `user_id`, and the request
context contains an actor and account role rather than an organisation ID.

Describe the implemented account/user and matter access boundary. If
organisation isolation is a future requirement or terminology from the
September test plan, label it accordingly. Keep the dated test results as
historical evidence rather than silently treating their terminology as the
current data model.

Locations: [quality requirements](<D:/projects/Draftly-Project/draftly-research/final-submission/final-report.tex:129>),
[testing approach](<D:/projects/Draftly-Project/draftly-research/final-submission/final-report.tex:326>),
[safety-rule summary](<D:/projects/Draftly-Project/draftly-research/final-submission/final-report.tex:351>),
[matter ownership](<D:/projects/Draftly-Project/draftly-platform/backend/src/modules/matter/infrastructure/orm.py:8>),
[repository predicate](<D:/projects/Draftly-Project/draftly-platform/backend/src/modules/matter/infrastructure/repository.py:125>),
[request context](<D:/projects/Draftly-Project/draftly-platform/backend/src/platform/request_context.py:16>).

### 6. State the registration-ready export limitation explicitly

The current exported rule pack marks all 32 form templates
`registrationReadyCapable: false`. The draft preflight policy checks that
capability. The report describes approval and export controls and tests of
their refusal paths, but does not state this concrete limitation.

Explain that working drafts, approval controls and export records do not
establish that a registration-ready instrument can be produced. This is a
missing qualification, not evidence that the report's refusal-test counts
are wrong.

Locations: [draft controls](<D:/projects/Draftly-Project/draftly-research/final-submission/final-report.tex:247>),
[interface outcome](<D:/projects/Draftly-Project/draftly-research/final-submission/final-report.tex:319>),
[form contract](<D:/projects/Draftly-Project/draftly-platform/backend/contracts/rta-rule-pack.v1.json:6742>),
[preflight check](<D:/projects/Draftly-Project/draftly-platform/backend/src/modules/draft/domain/policies.py:672>).

## Evidence and presentation improvements

### 7. The OCR evaluation needs its sample sizes and observed outcomes

The report says engines were compared and Vision was selected, but supplies
little of the experimental setup or numerical evidence. The presentation
records four matters, 38 documents, 282 inventory pages, a 26-page Vision
pilot and 37 labelled fields across four documents in one matter.

Include those distinct denominators and the actual criterion used for the
choice of engine. The pilot returned text on 26/26 pages; this is coverage,
not recognition or field accuracy. The saved metrics explicitly state that
unlabelled OCR output cannot be scored for correctness. Preserve the
existing statement that field accuracy remains unscored.

Locations: [document-reading design](<D:/projects/Draftly-Project/draftly-research/final-submission/final-report.tex:213>),
[evaluation paragraph](<D:/projects/Draftly-Project/draftly-research/final-submission/final-report.tex:401>),
[presentation evidence](<D:/projects/Draftly-Project/draftly-research/final-submission/presentation/TESTING_EVIDENCE.md>),
[OCR metrics](<D:/projects/Draftly-Project/draftly-research/ocr-benchmark/reports/vision-corpus-metrics.json>).

### 8. The interface figures demonstrate an old prototype

Both interface screenshots are dated 22 July. The captions honestly say
they are prototypes, but this leaves the final implementation section
without images of the current research workspace, Matter Agent, evidence
viewer or drafting/preflight interface.

Replace them with current synthetic captures and explain the demonstrated
path. The use-case diagram also has very small labels and large unused
space; redraw its layout for reading at the report's printed size. Existing
reviewed research figures should be checked against the older images used
in the report before replacing them.

Locations: [interface section](<D:/projects/Draftly-Project/draftly-research/final-submission/final-report.tex:299>),
[use-case figure](<D:/projects/Draftly-Project/draftly-research/final-submission/final-report.tex:124>).

### 9. The reviewed PowerPoint and its PDF are different submissions

`Draftly-Final-Academic-Presentation-Reviewed.pptx` contains 21 slides.
Its PDF contains 22. The PDF includes the contribution slide at page 21;
the PowerPoint goes from testing to the closing slide. Its numbered slides
still use `/ 22` footers. The original deck and the Slide19-Pipeline deck
each contain 22 slides.

Choose the intended deck. If removing contributions was intentional,
update the slide counters and re-export the PDF. Otherwise restore the
missing slide and re-export. Do not assume the file labelled Reviewed is
the authoritative version solely from its name.

### 10. Make the recorded test evidence traceable

The report's 3,906 backend passes, 348 frontend passes, 85.4% backend line
coverage and 63.9% branch coverage match the dated platform test completion
report. It also correctly discloses the wider browser failures. These are
not fresh results for the 8 October platform commit.

Add a source citation or appendix reference for the September test record,
with its date and revision. Keep any later test run separate. The current
report's reference list cites technologies and papers, but does not provide
a direct evidence reference for the platform test record.

Locations: [dated results](<D:/projects/Draftly-Project/draftly-research/final-submission/final-report.tex:331>),
[test completion report](<D:/projects/Draftly-Project/draftly-platform/docs/review/testing-report.md:169>).

## Other template checks

The independent numerical audit identified two additional corrections at
[line 398](<D:/projects/Draftly-Project/draftly-research/final-submission/final-report.tex:398>). The 114 misses are question–section
occurrences spanning 46 distinct section IDs; two of those occurrences are
reachable from a seed. Name the unit explicitly. The enrichment comparison
also concerns different subsets: S7 completes 9/21 enriched questions and
2/19 unmodified questions. It is not a paired before/after test of the same
questions, and 21/40 test inputs contain added facts.

The historical 3,521 headnote-recovery count needs its original run artifact;
the output snapshots consulted by the auditor contain 1,065 headnote rows.
That does not disprove a count taken at a different pipeline stage. The
74/100 grounding result, 58.1% usability score and preregistered 90% threshold
likewise need their held-out split, gate/judge outputs and preregistration
record attached. They currently have summary-level provenance in the reviewed
material. Define MRR and Act@10 when introducing Table 4.

The auditor did not receive the platform contract or dated test report as
raw numeric inputs. This broader review did inspect them: all stated
rule-pack counts match the current contract, and the September test figures
match the dated completion report. Neither check is a fresh execution of
the historical test suite.

The report uses a 12 pt document class, a single-paragraph abstract within
the 100–500 word range, numbered sections, the required major topics,
numbered figure captions and numbered references. Both algorithms use
Courier New at 8 pt in framed boxes, as requested.

The submission filename does not follow the template's instruction to use
an index number followed by the project title. Apply the required naming
convention to the delivered report; retain a stable source filename if
useful for the build. The template's group-report filename convention is
not clarified by the supplied document.

## Verified strengths and limits

All 35 numerical cells in the seven-system retrieval table agree with the
saved main-test matter-macro results to their displayed precision. The
52/60 Act counts, 4,557 sections, 17,854 provisions, 6,346 edges and test split
of 40 questions in 32 matters also reconcile. The report correctly says the
labels await attorney review, the leading pairwise intervals include zero,
and hosted lexical search differs from the offline experiments.

Do not remove those qualifications while improving the implementation
account. Matching a saved metric does not establish legal validity or a
production acceptance result.

## Reviewed report fingerprints

| File | SHA-256 |
| --- | --- |
| `final-report.tex` | `caacfd2dd1bebcbbe8d88da8ffefd4e66cbac9a4fa4a487aef882c9e072653ac` |
| `final-report.pdf` | `08b8b5c084f379743fb3012790ad9876f50616cd1ff2e5ae02611bdde9eb0ec0` |
| `Template for Final Report.docx` | `5c4b2eb9859d392495438f2f59e1c5318f17016f2f3907ade4bc2fc9b8116786` |
