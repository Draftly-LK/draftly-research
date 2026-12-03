# Poster claim-to-evidence audit

Date: 15 November 2026  
Artifact: `final-submission/neurips-poster-presentation/POSTER-PLAN.md`  
Verdict: PASS for paper fidelity after the three scope corrections. All displayed numbers match. Author metadata remains an explicit pre-export decision.

## Scope and method

This audit compares proposed visible copy, captions, table cells, formula,
selected reference attributions and resource labels with the six requested
source files. It checks fidelity to the paper, not the underlying experiments,
legal correctness, current website contents or conference requirements.
The auditor did not edit the plan. The parent editor applied the three scope corrections during this review, and the audit below records the corrected text.

Read directly:

- `final-submission/neurips-poster-presentation/POSTER-PLAN.md`
- `final-submission/research-paper/neurips_2026.tex`
- `final-submission/research-paper/paper-numbers.tex`
- `final-submission/research-paper/tables/main.tex`
- `final-submission/research-paper/tables/main-ci.tex`
- `final-submission/research-paper/references.bib`

The audit uses the supplied source text and resolves numerical macros through
`paper-numbers.tex`. Each numbered row is one audit item; a row can group
inseparable numbers, such as a system's R@20/C@20 pair. Repeated visible claims
are retained as separate rows when their location changes the scope available
to a reader. Line numbers refer to this snapshot.

Review independence: same-family, fresh delegated content review.  
Acceptance status: provisional.  
This is a poster-to-paper content check, not the raw-results assurance workflow
or a submission-readiness certificate.

## Category counts

| Category | Count | Meaning in this report |
| --- | ---: | --- |
| OK | 71 | Supported directly or by a faithful restatement/arithmetic reading of the supplied paper |
| NUMERIC-MISMATCH | 0 | A displayed value disagrees with the source |
| OVERCLAIM | 0 | A definite substantive assertion exceeds or contradicts the supplied evidence |
| MISSING-PRECONDITION | 0 | Wording needs a qualification to preserve the paper's scope |
| NOT-IN-PAPER | 5 | User/event/resource metadata or an expressly identified author inference; not automatically an error |
| SCOPE-NARROWED | 3 | The plan makes a more cautious or explicitly normative statement than the paper |
| Total | 79 | Numbered claim items below |

All seven R@20/C@20 pairs match `tables/main.tex`. The -0.031 paired
difference and [-0.156, +0.078] interval match both the numerical macros and
`tables/main-ci.tex`. No numerical correction is required.

## Resolved findings and remaining decisions

The parent editor resolved all three scope findings during this review:

1. H06 now says "Against provisional labels in this test" and specifies
   "complete-recall gain" in the opening takeaway.
2. D05 now describes comparison with a "separately annotated provisional
   reference bundle". The nearby planning note explicitly says annotation
   checking consulted corpus edges, so separate metric inputs do not imply
   graph-independent annotation.
3. G01 now names "evaluation code", matching the public-release scope.

No numerical or substantive paper-fidelity correction remains. Before export,
resolve H02's acknowledged author order/capitalization discrepancy. H04 and
G03?G04 are external metadata/link checks, not findings of incorrect research
content. Keep F06's "better seed retrieval" as an author-proposed next step;
its benefit was not measured, although existing retrieval components were
ablated. Final figure and layout checks belong to the build stage.

## Header and opening

| ID | Plan location and claim | Source file:line and short supporting excerpt | Category | Assessment |
| --- | --- | --- | --- | --- |
| H01 | 77: "Does Statutory Structure Help? Retrieving Every Indispensable Provision for Sri Lankan Conveyancing Scenarios" | `final-submission/research-paper/neurips_2026.tex:29`: `\title{Does Statutory Structure Help? Retrieving Every Indispensable Provision for Sri Lankan Conveyancing Scenarios}` | OK | Exact title text. Acceptance status comes from user metadata, not the title command. |
| H02 | 81: Himath Dhanapala · Praveen De Silva · Lahiru Dilshan · Nisansa de Silva | `final-submission/research-paper/neurips_2026.tex:32`: "Himath Dhanapala, Lahiru Dilshan, Praveen de Silva, Nisansa de Silva" | NOT-IN-PAPER | User-supplied metadata differs in order and capitalization. Plan lines 79–85 disclose this; do not silently treat either record as newly approved. |
| H03 | 89–90: Department of Computer Science & Engineering, University of Moratuwa, Sri Lanka | `final-submission/research-paper/neurips_2026.tex:33`: "Dept. of Computer Science & Engineering, University of Moratuwa, Sri Lanka" | OK | "Department" expands the paper's abbreviation. |
| H04 | 94: GlobalSouthAI · NeurIPS 2026 Affinity Event | `final-submission/research-paper/neurips_2026.tex:3–6`: "NeurIPS 2026 GlobalSouthAI workshop" and `\workshoptitle{GlobalSouthAI}` | NOT-IN-PAPER | Paper supports event name/year; "Affinity Event" is event metadata outside this audit's paper evidence. |
| H05 | 98: Complete legal support requires every indispensable provision | `final-submission/research-paper/neurips_2026.tex:42–44`: "answered only when every provision it turns on is in hand" | OK | Research motivation/definition of completeness, not a separately established legal rule. |
| H06 | 98?100: Against provisional labels in this test, statutory graph did not demonstrate a complete-recall gain over hybrid | `final-submission/research-paper/neurips_2026.tex:279?281`: "Against proposed labels on ... test questions ... do not demonstrate a complete-recall gain" | OK | Corrected during review; opening now carries the label, test and metric qualifications. |

## Problem and metric

| ID | Plan location and claim | Source file:line and short supporting excerpt | Category | Assessment |
| --- | --- | --- | --- | --- |
| B01 | 107, 111: A conveyancing scenario can depend on several provisions; one missing provision can leave an answer incomplete | `final-submission/research-paper/neurips_2026.tex:71–77`: "turns on several provisions at once"; "legally incomplete" | OK | Faithful statement of the paper's motivation. |
| B02 | 112–113: Motivating question asks whether a notary may attest outside their judicial zone | `final-submission/research-paper/neurips_2026.tex:71–72`: "Whether a Sri Lankan notary may attest a deed outside the notary's judicial zone" | OK | Accurately attributes the example to the paper. |
| B03 | 113–115: Bundle spans territorial authority, two-notary responsibilities and valid notarial execution | `final-submission/research-paper/neurips_2026.tex:72–75`: "limiting territorial authority"; "when two notaries participate"; "validity of notarial execution" | OK | The plan gives no additional legal conclusion or new section citation. |
| B04 | 115–116: Partial retrieval can appear grounded while being incomplete | `final-submission/research-paper/neurips_2026.tex:75–77`: "Retrieving one or two ... looks grounded and is legally incomplete" | OK | Modal wording is at least as cautious as the paper. |
| B05 | 118–119: Ask whether Act hierarchy and typed relationships help retrieve every indispensable section in Sri Lankan conveyancing | `final-submission/research-paper/neurips_2026.tex:97–108`: "does structure-aware retrieval improve recall of every legally indispensable provision"; "typed relationships" | OK | Research question, not an improvement claim. |
| B06 | 128–129: C@20 credits only questions whose every proposed indispensable section is in the first 20 | `final-submission/research-paper/neurips_2026.tex:213–216`: "C@k ... is 1 only when all of them are retrieved"; `final-submission/research-paper/neurips_2026.tex:169–173`: "gold is labelled proposed" | OK | Correct specialization to k = 20. |
| B07 | 130: Partial coverage receives no complete-recall credit | `final-submission/research-paper/neurips_2026.tex:215–216`: "is 1 only when all of them are retrieved" | OK | Correct binary complement. |
| B08 | 130–131: Average questions within a matter, then across matters | `final-submission/research-paper/neurips_2026.tex:219–220`: "Questions from one matter are averaged first"; `final-submission/research-paper/neurips_2026.tex:224`: "matter-macro means" | OK | Preserves the reported unit of aggregation. |
| B09 | 135: `C@20(q) = 1 if G(q) is a subset of Top20(q); otherwise 0` | `final-submission/research-paper/neurips_2026.tex:213–216`: "share ... in the top k"; "1 only when all ... retrieved" | OK | The set-inclusion indicator matches the operational definition. Eligible proposed-gold questions have at least one indispensable provision at lines 351–352. |
| B10 | 137–140: G is proposed indispensable set; per-question indicator differs from matter mean; extra retrieval is allowed | `final-submission/research-paper/neurips_2026.tex:169–173`: "gold is labelled proposed"; `final-submission/research-paper/neurips_2026.tex:213–220`: "all ... retrieved"; "averaged first" | OK | Helpful clarification. The paper's shorthand "set-level exact match" at line 216 does not override its stated all-retrieved-at-cutoff definition. |

## Corpus and benchmark

| ID | Plan location and claim | Source file:line and short supporting excerpt | Category | Assessment |
| --- | --- | --- | --- | --- |
| C01 | 148–149: Law College conveyancing course tables guide 52 principal enactments | `final-submission/research-paper/neurips_2026.tex:123–125`: "statutes named in ... conveyancing course tables"; `final-submission/research-paper/paper-numbers.tex:2`: `\newcommand{\nPrincipal}{52}` | OK | Selection basis and count match. |
| C02 | 149: 60 amending Acts | `final-submission/research-paper/neurips_2026.tex:128–129`: "amending Acts kept as separate documents"; `final-submission/research-paper/paper-numbers.tex:3`: `\newcommand{\nAmending}{60}` | OK | Count matches the frozen corpus, not the complete amendment history. |
| C03 | 149–150: 4,557 sections; sections are retrieval and scoring unit | `final-submission/research-paper/neurips_2026.tex:130–131`: "sections (the retrieval and scoring unit)"; `final-submission/research-paper/paper-numbers.tex:4`: `\newcommand{\nSections}{4,557}` | OK | Correct denominator. |
| C04 | 150: 6,346 typed edges | `final-submission/research-paper/neurips_2026.tex:131–134`: "Six edge types ... derived from the trees"; `final-submission/research-paper/paper-numbers.tex:7`: `\newcommand{\nEdges}{6,346}` | OK | Count matches. |
| C05 | 151: Amending Acts remain separate source documents | `final-submission/research-paper/neurips_2026.tex:128–129`: "kept as separate documents so amendment relationships have a source node" | OK | Matches the construction. |
| C06 | 151–153: Definitions, exceptions, qualifications, procedures, cross-references and amendments; heuristic typing and structural checks | `final-submission/research-paper/neurips_2026.tex:127–140`: "checked structurally, not legally"; "defines ... excepts ... qualifies ... procedurally_requires ... cross_references"; "amends"; "typing is a heuristic" | OK | All six types and the validation scope are preserved. |
| C07 | 155: Sixteen examination papers provide scenario questions | `final-submission/research-paper/neurips_2026.tex:142–144`: "atomic questions split out of sixteen Sri Lanka Law College conveyancing papers" | OK | Count and source match. |
| C08 | 155–157: Research agent proposes three roles with excerpts; second agent checks annotations | `final-submission/research-paper/neurips_2026.tex:150–159`: "researched by one agent"; "checked by a second"; "verbatim excerpt"; "indispensable, supporting or background" | OK | Faithful compression; neither automated check is attorney validation. |
| C09 | 158: 50 scored statute-only questions in 40 matters | `final-submission/research-paper/neurips_2026.tex:161–168`: "statute-only ... questions in ... matters"; `final-submission/research-paper/paper-numbers.tex:24,27–28`: 50 statute-only, 50 gold questions, 40 gold matters | OK | Matches eligibility and totals. |
| C10 | 158–159: Development has 10 questions in eight matters | `final-submission/research-paper/neurips_2026.tex:167–168`: "split is by matter: development"; `final-submission/research-paper/paper-numbers.tex:39–40`: 8 matters, 10 questions | OK | Correct order and values. |
| C11 | 159: Testing has 40 questions in 32 matters | `final-submission/research-paper/neurips_2026.tex:167–168`: "test"; `final-submission/research-paper/paper-numbers.tex:41–42`: 32 matters, 40 questions | OK | Correct order and values. |
| C12 | 159–160: Shared fact patterns stay together across the split | `final-submission/research-paper/neurips_2026.tex:145–146`: "sharing a fact pattern form a matter and are never split across ... dataset splits" | OK | Preserves the grouping rule. |
| C13 | 168–169: Corpus construction gives section index and typed graph; structural checks do not establish legal indispensability | `final-submission/research-paper/neurips_2026.tex:302–306`: "section index and a heuristically typed statutory graph"; "structurally checked, not lawyer-validated for legal indispensability" | OK | Exact scope of the paper's corpus-figure caption. |
| C14 | 172–173: Figure includes 17,854 sub-section provisions, distinct from the 4,557 scoring sections | `final-submission/research-paper/neurips_2026.tex:130–131`: "sections (the retrieval and scoring unit) ... sub-section provisions"; `final-submission/research-paper/paper-numbers.tex:4,6`: 4,557 and 17,854 | OK | These are planned in-figure counts. This check verifies their values, not the actual image rendering. |

## Retrieval comparison

| ID | Plan location and claim | Source file:line and short supporting excerpt | Category | Assessment |
| --- | --- | --- | --- | --- |
| D01 | 181: Seven retrievers use the same scenario query and frozen section corpus | `final-submission/research-paper/neurips_2026.tex:189–202`: "All systems take the same query" and S1–S7; `final-submission/research-paper/neurips_2026.tex:394–399`: "same scenario question and section index ... throughout" | OK | S6/S7 routing still changes the candidate subset, as described in the plan. |
| D02 | 182–184: Lexical, dense, RRF hybrid, hybrid cross-encoder, hierarchical and structure-aware systems | `final-submission/research-paper/neurips_2026.tex:191–207`: "S1 is BM25"; "S2 ... field-weighted"; "S3 ... dense"; "S4 ... reciprocal rank fusion"; "S5 reranks"; "S6"; "S7" | OK | Six named families contain seven systems because lexical retrieval has two variants. |
| D03 | 186–188: Hybrid ranking → Act routing → seeds → typed expansion → scenario-date filter → reranking | `final-submission/research-paper/neurips_2026.tex:196–207`: "fuses S2 and S3"; "top ... Acts"; "routed sections as seeds"; "typed edge"; "reference date"; "reranks" | OK | Correct stage order and mechanism. |
| D04 | 186?189, 206?207: Typed expansion appears in S7's retrieval stages and caption | `final-submission/research-paper/neurips_2026.tex:396?398`: "typed graph edges enter S7's expansion stage only" | OK | Correct placement within the retrieval comparison. |
| D05 | 188?189: Compare with separately annotated provisional reference bundle | `final-submission/research-paper/neurips_2026.tex:150?159`: "researched by one agent"; "checked by a second"; verifier checks "omissions along the corpus edges" | OK | Corrected during review. Planning note at 201?202 preserves graph-assisted annotation checking and avoids claiming graph-independent labels. |
| D06 | 189, 206–207: Each system returns its own ranked list and is independently evaluated against proposed bundle | `final-submission/research-paper/neurips_2026.tex:189–191`: "All systems ... return sections"; `final-submission/research-paper/neurips_2026.tex:394–399`: "Returned top-k sections are compared with a proposed indispensable bundle" | OK | Describes separate outputs/scoring, not independent data construction. |
| D07 | 191: Hyperparameters selected on development matters | `final-submission/research-paper/neurips_2026.tex:220–221`: "Hyperparameters were chosen on the development split"; `final-submission/research-paper/neurips_2026.tex:167–168`: "split is by matter" | OK | Correct split boundary. |
| D08 | 191–192: Test scores/differences use matter averaging and 2,000 bootstrap resamples | `final-submission/research-paper/neurips_2026.tex:219–221`: "means and 95% intervals are matter-level bootstraps ... comparisons are paired"; `final-submission/research-paper/paper-numbers.tex:43`: 2,000 | OK | Preserve the distinction between displayed matter-macro scores and bootstrap uncertainty when designing the result block. |
| D09 | 206–207: Typed-graph expansion used only by structure-aware system | `final-submission/research-paper/neurips_2026.tex:394–399`: "S7 adds typed-edge expansion"; "typed graph edges enter S7's expansion stage only" | OK | Correct among the seven evaluated systems; it says nothing about annotation tools. |

## Main result and complete numerical table

| ID | Plan location and claim | Source file:line and short supporting excerpt | Category | Assessment |
| --- | --- | --- | --- | --- |
| E01 | 219: Hierarchical retrieval has highest observed C@20 | `final-submission/research-paper/tables/main.tex:5–11`: C@20 values 0.281, 0.281, 0.188, 0.344, 0.234, 0.375, 0.312 | OK | 0.375 is the largest observed value. "Observed" avoids a significance claim. |
| E02 | 220: Structure-aware 0.312; hybrid fusion 0.344 | `final-submission/research-paper/tables/main.tex:8,11`: RRF C@20 0.344; bundle C@20 0.312; `final-submission/research-paper/paper-numbers.tex:44–45`: same values | OK | Both values match. |
| E03 | 221: S7 minus hybrid paired difference -0.031 | `final-submission/research-paper/tables/main-ci.tex:18,23`: "S7 minus the named system"; "vs Hybrid RRF ... -0.031"; `final-submission/research-paper/paper-numbers.tex:50`: -0.031 | OK | Use the reported difference, not 0.312 - 0.344 = -0.032 from rounded entries. |
| E04 | 221–222: 95% matter-bootstrap interval [-0.156, +0.078] | `final-submission/research-paper/tables/main-ci.tex:18,23`: "Paired matter-level bootstrap ... (95% CI)"; "[-0.156, +0.078]"; `final-submission/research-paper/paper-numbers.tex:51–52`: same bounds | OK | Interval and paired comparison match. |
| E05 | 222: Interval includes zero | `final-submission/research-paper/tables/main-ci.tex:23`: "[-0.156, +0.078]" | OK | Zero lies between the displayed bounds. |
| E06 | 215, 224–225: No demonstrated complete-recall gain from tested routing/explicit-edge system over hybrid | `final-submission/research-paper/neurips_2026.tex:279–281`: "tested Act routing and explicit-edge expansion do not demonstrate a complete-recall gain" | OK | Supported in the result panel with its nearby metric, interval and provisional-label caption. |
| E07 | 225–226: Results do not establish equivalence | `final-submission/research-paper/neurips_2026.tex:233–236`: "differences ... are uncertain"; `final-submission/research-paper/tables/main-ci.tex:23`: interval spans negative and positive differences | SCOPE-NARROWED | Correct statistical caution. Paper reports an uncertainty interval, not an equivalence test. |
| E08 | 232: BM25 R@20 0.491; C@20 0.281 | `final-submission/research-paper/tables/main.tex:5`: "BM25 & 0.452 & 0.491 & 0.250 & 0.281" | OK | Both columns match. |
| E09 | 233: Field-weighted BM25 R@20 0.482; C@20 0.281 | `final-submission/research-paper/tables/main.tex:6`: "Field-weighted BM25 & 0.456 & 0.482 & 0.250 & 0.281" | OK | Both columns match. |
| E10 | 234: Dense retrieval R@20 0.379; C@20 0.188 | `final-submission/research-paper/tables/main.tex:7`: "Dense (bge-base) & 0.282 & 0.379 & 0.125 & 0.188" | OK | Both columns match. Shorter display name does not change the system. |
| E11 | 235: BM25F + dense RRF R@20 0.546; C@20 0.344 | `final-submission/research-paper/tables/main.tex:8`: "BM25F + dense (RRF) & 0.454 & 0.546 & 0.266 & 0.344" | OK | Both columns match. |
| E12 | 236: Hybrid + cross-encoder R@20 0.413; C@20 0.234 | `final-submission/research-paper/tables/main.tex:9`: "Hybrid + cross-encoder & 0.250 & 0.413 & 0.125 & 0.234" | OK | Both columns match. |
| E13 | 237: Hierarchical Act-to-section R@20 0.496; C@20 0.375 | `final-submission/research-paper/tables/main.tex:10`: "Hierarchical Act...section & 0.447 & 0.496 & 0.297 & 0.375" | OK | Both columns match. |
| E14 | 238: Hierarchical + typed expansion R@20 0.480; C@20 0.312 | `final-submission/research-paper/tables/main.tex:11`: "Hierarchical + bundle (ours) & 0.454 & 0.480 & 0.281 & 0.312"; `final-submission/research-paper/neurips_2026.tex:202–207`: S7 expansion/filter/reranker | OK | Correct S7 values. The new row label is shorthand; the method text correctly retains S7's filter/reranker, so it does not assert a pure expansion-only ablation. |
| E15 | 242–243: Test 40 questions/32 matters; matter-averaged; provisional labels | `final-submission/research-paper/neurips_2026.tex:224`: "Test split ... matter-macro means"; `final-submission/research-paper/paper-numbers.tex:41–42`: 32/40; `final-submission/research-paper/neurips_2026.tex:109–110`: "every number ... agent-produced proposed labels" | OK | Correct local qualification for the results. |
| E16 | 243: R@20 is share of indispensable sections found | `final-submission/research-paper/neurips_2026.tex:213–214`: "share of a question's indispensable sections in the top k" | OK | At cutoff 20, as the column label states. |
| E17 | 244: C@20 requires all indispensable sections | `final-submission/research-paper/neurips_2026.tex:215–216`: "1 only when all of them are retrieved" | OK | Matches the indicator and all-or-nothing credit. |

## Diagnosis, limitations and future work

| ID | Plan location and claim | Source file:line and short supporting excerpt | Category | Assessment |
| --- | --- | --- | --- | --- |
| F01 | 254: Most missing dependencies outside one-hop reach | `final-submission/research-paper/neurips_2026.tex:255–259`: 114 missed, two reachable; "most ... dependencies lack a one-edge path" | OK | A descriptive diagnosis for S7's retrieved seeds. |
| F02 | 258–260: 114 indispensable sections missed outside rank 20; two reachable from any retrieved seed by one typed edge | `final-submission/research-paper/neurips_2026.tex:255–257`: "Of the 114 indispensable sections S7 left outside its top 20, two were reachable by a single typed edge" | OK | Exact reported counts and cutoff. These are aggregate misses, not 114 unique corpus sections. |
| F03 | 260: Definition edges dominate: 3,780 of 6,346 | `final-submission/research-paper/neurips_2026.tex:257–258`: "dominated by term-matching definition edges"; `final-submission/research-paper/paper-numbers.tex:7–8`: 6,346 and 3,780 | OK | Correct counts; definition edges exceed half the total. |
| F04 | 261–262: Most proposed dependencies lack a one-hop seed path | `final-submission/research-paper/neurips_2026.tex:258–259`: "most proposed-gold dependencies lack a one-edge path from retrieved seeds" | OK | Faithful diagnosis. The plan's explicit warning against causal ablation language at lines 267–269 should remain in the design review. |
| F05 | 264–265: Diagnosis motivates richer legal relations, untested here | `final-submission/research-paper/neurips_2026.tex:282–283`: "one-hop graph leaves most ... unreachable; richer legal relations remain untested" | OK | Paper's stated future direction. |
| F06 | 264–265: Diagnosis motivates better seed retrieval, untested here | `final-submission/research-paper/neurips_2026.tex:255–259`: unreachable from "retrieved seeds"; `final-submission/research-paper/neurips_2026.tex:286–288`: future "domain adaptation of the dense retriever and cross-encoder" | NOT-IN-PAPER | Plausible author inference, not an explicitly reported experiment or exact future-work phrase. Keep it prospective; current routing/dense/reranking components were tested and ablated. |
| F07 | 269: "2 of 114 misses reachable in one hop from retrieved seeds" | `final-submission/research-paper/neurips_2026.tex:255–257`: "114 ... two ... single typed edge" | OK | Correct compact callout, provided S7/top-20 context stays nearby. |
| F08 | 279: All scores use agent-produced proposed labels | `final-submission/research-paper/neurips_2026.tex:109–110`: "every number here is measured against agent-produced proposed labels" | OK | Essential limitation retained. |
| F09 | 279–280: Three independent attorneys have not yet validated the labels | `final-submission/research-paper/neurips_2026.tex:169–173`: "three attorneys-at-law will rate independently"; "no rating has been collected" | OK | Correct planned count/status; does not imply attorneys have already agreed. |
| F10 | 280–281: Review may change indispensable sets and system rankings | `final-submission/research-paper/neurips_2026.tex:266–268`: "add, remove or relabel ... changing recall values and possibly system rankings" | OK | Scope and uncertainty preserved. |
| F11 | 281–282: Small test, statute-only questions, frozen corpus | `final-submission/research-paper/neurips_2026.tex:268–271`: "Only statute-only questions ... frozen corpus"; test questions/matters "so intervals are wide" | OK | Paper's scope restriction. |
| F12 | 282–283: Temporal filter uses insertion years rather than full histories | `final-submission/research-paper/neurips_2026.tex:271–273`: "temporal filtering uses insertion years rather than version histories" | OK | Matches stated limitation. |
| F13 | 283: Answer generation not evaluated | `final-submission/research-paper/neurips_2026.tex:273–274`: "Answer generation is not scored" | OK | Matches evaluation scope. |
| F14 | 285–286: Next obtain independent attorney ratings and remeasure validated labels | `final-submission/research-paper/neurips_2026.tex:284–286`: "three-attorney validation"; "every result can be re-measured against lawyer-approved labels" | OK | Planned work, not completed validation. |
| F15 | 286–287: Richer relations, legal-domain retrievers and case-law questions remain future work | `final-submission/research-paper/neurips_2026.tex:272–273`: "richer relations and legal-domain rerankers are untested"; `final-submission/research-paper/neurips_2026.tex:286–288`: "domain adaptation of the dense retriever and cross-encoder"; "reserved case-law questions" | OK | "Legal-domain retrievers" summarizes the planned dense/reranker adaptation. |
| F16 | 291–292: Evaluate in intended jurisdiction and separate legal validation from automated agreement | `final-submission/research-paper/neurips_2026.tex:97–110`: Sri Lankan/low-resource scope; `final-submission/research-paper/neurips_2026.tex:169–173`: "Agent agreement is not legal validation" | SCOPE-NARROWED | Normative author takeaway, explicitly identified as such at plan lines 290–291. The jurisdiction advice is an inference, not measured cross-jurisdiction transfer. |

## Footer, references and access

| ID | Plan location and claim | Source file:line and short supporting excerpt | Category | Assessment |
| --- | --- | --- | --- | --- |
| G01 | 301: "Paper, evaluation code and provisional benchmark" | `final-submission/research-paper/neurips_2026.tex:358?365`: "provisional benchmark and evaluation code"; release "excludes the frozen Act text and retrieval systems needed to reproduce ... runs" | OK | Corrected during review; label now matches released scope. Actual hub contents were not checked. |
| G02 | 302: Agent-produced reference labels; attorney validation pending | `final-submission/research-paper/neurips_2026.tex:63–66`: "agent-produced labels ... provisional reference labels and await three-attorney validation" | OK | Exact status. |
| G03 | 304–305: Existing project resource hub at `https://draftly-lk.github.io/draftly-research/` | No matching resource-hub URL in the supplied paper files. `final-submission/research-paper/neurips_2026.tex:358–365` instead documents the Hugging Face release. | NOT-IN-PAPER | Project/resource metadata. Verify availability and destination contents during the build; no inference of an invalid URL. |
| G04 | 306–307: Direct paper destination `https://openreview.net/forum?id=OEcYX02jD9` | No matching OpenReview URL in the supplied paper files. Plan lines 302–303 explicitly attribute it to the user. | NOT-IN-PAPER | User-supplied metadata, not a research claim. Verify before export as the plan already requires. |
| G05 | 314–316: `cormack2009rrf` for reciprocal rank fusion | `final-submission/research-paper/neurips_2026.tex:196`: "reciprocal rank fusion" cites this key; `final-submission/research-paper/references.bib:11–17`: Cormack, Clarke, Buettcher; "Reciprocal Rank Fusion Outperforms Condorcet and Individual Rank Learning Methods"; SIGIR, 2009, 758–759 | OK | Attribution and bibliographic record match the paper. This is not an external bibliographic authenticity audit. |
| G06 | 315–317: `lee2025koblex` for complete-set retrieval context | `final-submission/research-paper/neurips_2026.tex:213–217`: complete-indispensable recall invokes KoBLEX; `final-submission/research-paper/references.bib:54–62`: Lee et al.; "KoBLEX: Open Legal Question Answering with Multi-hop Reasoning"; EMNLP 2025, 4019–4053 | SCOPE-NARROWED | Appropriate context citation. Do not label the poster's subset-at-cutoff indicator as literal equality of returned and gold sets or claim external metric identity without checking KoBLEX. |
| G07 | 317: Full bibliography available through the paper | `final-submission/research-paper/neurips_2026.tex:290–291`: `\bibliographystyle{plainnat}` and `\bibliography{references}`; `final-submission/research-paper/references.bib:1–168`: bibliography records | OK | Source paper includes the bibliography. Delivery through a final link still depends on link verification. |

## Planning directions and non-empirical material

The following are deliberately separated from the 79 visible-content items:

- Plan lines 3–5, 25–71 and 371–393 describe status, conference/template
  requirements, physical dimensions, point sizes, word budgets, layout and
  build sequence. They require project, template, event or rendered-artifact
  evidence, not the research paper. The dimensions and font budgets are not
  benchmark numbers.
- Plan lines 9–21 summarize the same motivation, contribution, negative result
  and provisional scope mapped above. The ban on a deployed-advisor framing or
  a universal graph-failure claim is a prudent editorial constraint, not
  additional empirical evidence.
- Plan lines 161–172, 193–207 and 318–340 choose assets and describe expected
  legibility/provenance. This audit checks stated captions/counts only. It does
  not inspect pixels, vector content, alternate figures, actual logo rights,
  figure readability or final layout.
- The benchmark-figure correction at plan lines 331–335 is consistent with
  `final-submission/research-paper/neurips_2026.tex:367–377`: three independent attorneys,
  at least two-of-three agreement on every indispensable provision and
  statute-only status, with disagreements going to adjudication. The reported
  current image's "two annotators plus third adjudicator" depiction was not
  visually inspected in this text-only audit.
- The omission request at plan lines 342–344 is editorial/user metadata. The
  omitted four-or-more-section result does appear at
  `final-submission/research-paper/neurips_2026.tex:253–256`, but its omission creates no
  contradiction in the retained comparison.
- The selected-reference text at plan lines 310–314 is a proposed attribution.
  The requested bibliography supports those citation keys. No reference entry
  or external source has been invented here.
- The closing sentence and better-seed suggestion are author takeaways.
  They must remain distinguishable from observed gains or validated legal
  conclusions.

## Revision of 15 November 2026: worked example and difficulty chart

| ID | Poster location and claim | Source and supporting evidence | Category | Assessment |
| --- | --- | --- | --- | --- |
| R1 | Panel 1, Fig. 1: M027-Q01 scenario (three-year Negombo lease, lessor cannot reach the Colombo notary) | Paper Appendix C, "Public input"; development split, not test | OK | Paraphrased; no test item exposed |
| R2 | Fig. 1: 9 provisions in 6 sections (7-1840/s2, 1-1907/s2, s31, s32, 23-1927/s8, s14) across 3 Acts | Paper Appendix C provision table; `data/evaluvation/statutory-qa-v1/annotations/matters/M027/legal-map.json` `indispensable_provision_ids` | OK | s.31 holds rules 12, 22, 25 and 30A, so 9 provisions map to 6 scored sections |
| R3 | Fig. 1: 4 legal hops | `legal-map.json` `legal_hop_count: 4`; Appendix C "legal hop count 4" | OK | Matches |
| R4 | Fig. 1 arrows: jointly required, defines, qualifies, procedurally requires | Appendix C "Reasoning edges"; only edges between indispensable sections drawn | OK | Captioned as annotator reasoning links, not corpus edges |
| R4a | Panel 1 scenario: Kanthi, a Colombo notary; Shantha's three-year Negombo lease to Ananda; Shantha cannot come to Colombo | Appendix C "Public input" (exam-paper names, not client data) | OK | Paraphrased; rent omitted |
| R4e | Panel 1: "Legal retrieval benchmarks mostly score passages one at a time" | Paper §1: benchmarks "have mostly scored cases or passages independently" | OK | Paraphrase |
| R4f | Panel 1: this question counts only if all six sections reach the top 20 | C@20 definition (§4) applied to R2's six sections | OK | Definition, not a measured result |
| R4b | Panel 3: 667 atomic questions from 16 Law College papers (2018–2026) narrow to 50 statute-only questions in 40 matters; test 40 / 32, development 10 / 8 | Paper §2 "Questions and annotation" and §2 split; Appendix B Table 2 | OK | Matches |
| R4c | Panel 3 steps: research agent assigns roles; verifier that has not seen the research re-checks citations, dates in force, omissions; deterministic validator requires verbatim excerpts and rejects case-law citations | Paper §2 and Appendix B "Annotation checks" | OK | "Blind" paraphrases "had not seen the research" |
| R4d | Panel 3 gold set: 23 statutes, 84 indispensable sections, 31 of 50 need three or more, 17 span more than one Act | Paper §2 and Appendix B Table 2 | OK | Matches |
| R5 | Panel 6, Fig. 5: C@20 by bundle size; 3 / 12 / 5 / 20 questions; ranges 0.33–1.00, 0.25–0.67, 0.20–0.40, 0.00 | Paper §4 "Ablations and errors"; computed from `experiments/metrics/main-test/S*.per-question.jsonl` | OK | `build-difficulty-chart.py` asserts counts and ranges against the paper and fails on drift |
| R6 | Fig. 5: ours 1.00 / 0.58 / 0.20 / 0.00 | `S7_bundle.per-question.jsonl` (`n_ind`, `complete@20`) | OK | Question-level means, as the paper's bucket figures are |
| R7 | Panel 5: our row renamed "Hierarchical + bundle (ours)" and highlighted | Paper Table 1 row name | OK | Values unchanged; best-per-metric bold unchanged |
| R8 | Panel 5 interval: "Ours − BM25F + dense (RRF), C@20: −0.031 [−0.156, +0.078]" | Paper §4 and Appendix F paired differences | OK | Comparator named explicitly |
| R9 | Panel 6: most missed sections have no one-hop link from a retrieved seed | Paper §4: two of 114 missed sections reachable by one typed edge | OK | Reworded to stay within the paper's claim |
| R10 | Header emails | Paper title block; ordered to follow the NeurIPS author order the user chose | Metadata | Author order follows the NeurIPS listing, which differs from the paper PDF |

## Verification and remaining boundary

The R@20/C@20 table was checked row by row, and count/split/result macros were
cross-checked against the prose. The metric formula preserves set inclusion
and matter-level averaging. The comparison retains the reported paired
difference rather than subtracting rounded table cells.

No raw legal documents were read, no legal conclusions were added, and no
attorney-validation status was inferred beyond the paper. All paper claims
remain provisional under the authors' stated label limitations. Final
rendered-figure fidelity, current resource links, author metadata and conference
requirements remain separate build checks.

Markdown validation: `npx.cmd markdownlint-cli2 final-submission/neurips-poster-presentation/CLAIM-EVIDENCE.md` passed with zero issues.
