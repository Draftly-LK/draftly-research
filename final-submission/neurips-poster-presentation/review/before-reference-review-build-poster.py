"""Build the two-column editorial poster, with embedded original assets."""
from pathlib import Path
import base64
import hashlib
import json

ROOT = Path(__file__).resolve().parent


def image(name):
    path = ROOT / name
    return 'data:image/png;base64,' + base64.b64encode(path.read_bytes()).decode()


html = '''<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Draftly — GlobalSouthAI research poster</title>
<!-- Editorial typography and Indigo Porcelain palette adapted from Guizang PPT Skill.
https://github.com/op7418/guizang-ppt-skill — license: poster-assets/LICENSE-guizang -->
<style>
:root{--ink:#0a1f3d;--paper:#f1f3f5;--tint:#e4e8ec;--muted:#526477;--line:#bdc8d2;--gold:#b68d35}
*{box-sizing:border-box}html,body{margin:0;background:#d2d6dc;color:var(--ink)}body{font-family:Arial,Helvetica,sans-serif}a{color:inherit}button{cursor:pointer}
.tools{position:fixed;top:12px;left:50%;transform:translateX(-50%);display:flex;align-items:center;gap:12px;padding:10px 18px;background:var(--ink);color:white;z-index:5;font-size:14px;white-space:nowrap}.tools button{background:transparent;border:1px solid #ffffff65;padding:7px 10px;color:white}
.stage{margin:76px auto 30px;position:relative}.poster{width:610mm;height:850mm;background:var(--paper);padding:15mm 17mm;display:flex;flex-direction:column;gap:6mm;transform-origin:top left}
.header{position:relative;border-bottom:2px solid var(--ink);padding-bottom:6mm;flex:none}.brand{display:flex;justify-content:space-between;align-items:center;gap:12mm;min-height:10mm;margin-bottom:5mm}.eyebrow{font-family:'Courier New',monospace;font-size:16pt;letter-spacing:.1em;text-transform:uppercase;font-weight:700}.brand img{position:absolute;right:0;top:0;width:21mm;height:23mm;object-fit:contain}
h1{font-family:Georgia,'Times New Roman',serif;font-size:55pt;line-height:1.05;letter-spacing:-.025em;font-weight:400;margin:0 0 5mm}h1 span{display:block;font-size:42pt;margin-top:3mm}
.authors{font-size:21pt;margin:0 0 2mm}.affiliation{font-size:18pt;color:var(--muted);margin:0}
.columns{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:14mm;flex:1;min-height:0;align-items:start}.column{display:flex;flex-direction:column;gap:4.5mm;min-width:0}.column.right{border-left:1px solid var(--line);padding-left:7mm;margin-left:-7mm}
section{min-width:0;border-bottom:1px solid var(--line);padding-bottom:4mm}section:last-child{border-bottom:0;padding-bottom:0}
.label{font-family:'Courier New',monospace;font-size:15pt;text-transform:uppercase;letter-spacing:.06em;margin:0 0 3mm;color:var(--muted)}.label b{color:var(--gold);margin-right:3mm}
h2{font-family:Georgia,'Times New Roman',serif;font-size:34pt;font-weight:400;line-height:1.1;letter-spacing:-.02em;margin:0 0 4mm}h3{font-size:21pt;margin:0 0 3mm}
p{font-size:20pt;line-height:1.28;margin:0 0 3mm}p:last-child{margin-bottom:0}.small{font-size:18pt;line-height:1.35}.emphasis{font-family:Georgia,serif;font-size:25pt;line-height:1.25}
figure{margin:4mm 0 0}figure img{display:block;width:100%;height:auto;object-fit:contain}figcaption{font-size:16pt;line-height:1.35;color:var(--muted);margin-top:3mm}
.metric{padding:5mm;background:var(--tint);border:0}.formula{font-family:Georgia,serif;font-style:italic;font-size:27pt;line-height:1.2;margin:4mm 0}.stats{display:grid;grid-template-columns:repeat(3,1fr);gap:4mm;margin:5mm 0}.stats strong{display:block;font-family:Georgia,serif;font-size:36pt;font-weight:400;line-height:1.1}.stats span{font-size:17pt;line-height:1.2}.stats.two{grid-template-columns:1fr 1fr}.stats.two strong{font-size:40pt}
.status{border-left:3px solid var(--gold);padding:3mm 0 3mm 4mm;margin-top:4mm;font-size:20pt;line-height:1.3}
.scores{display:grid;grid-template-columns:1fr 1fr;gap:6mm;margin:5mm 0}.scores strong{display:block;font-family:Georgia,serif;font-size:44pt;line-height:1;font-weight:400}.scores span{display:block;font-size:18pt;margin-top:2mm}
table{width:100%;border-collapse:collapse;font-size:19pt;line-height:1.25;margin:4mm 0 3mm}th{font-size:17pt;padding:3mm 1mm;border-top:2px solid var(--ink);border-bottom:1px solid var(--ink);text-align:right}td{padding:2.5mm 1mm;border-bottom:1px solid var(--line);text-align:right}td:first-child,th:first-child{text-align:left}td:first-child{width:70%}.focus{background:var(--tint);font-weight:700}.ci{background:var(--tint);padding:5mm;margin:4mm 0;font-size:20pt;line-height:1.35}.ci strong{font-size:23pt}.diagnosis{font-family:Georgia,serif;font-size:51pt;line-height:1.1;margin:4mm 0}.diagnosis span{font-family:Arial,sans-serif;font-size:19pt}
.footer{border-top:2px solid var(--ink);padding-top:5mm;display:grid;grid-template-columns:1fr 31mm;gap:8mm;flex:none}.footer h3{font-size:21pt;margin-bottom:2mm}.footer p{font-size:14pt;line-height:1.3;margin:2mm 0 0}.footer a{font-size:18pt}.footer img{width:29mm;height:29mm;image-rendering:pixelated}.footer .refs{color:var(--muted)}
@page{size:610mm 850mm;margin:0}@media print{html,body{background:none;width:610mm;height:850mm}.tools{display:none!important}.stage{margin:0!important;width:610mm!important;height:850mm!important}.poster{transform:none!important;print-color-adjust:exact;-webkit-print-color-adjust:exact}}
</style></head><body>
<nav class="tools"><span>Poster · 61 × 85 cm · two columns</span><button onclick="fit()">Fit</button><button onclick="actual()">100%</button><button onclick="window.print()">Print / save PDF</button><a href="poster-preview.png">PNG preview</a></nav>
<div class="stage"><article class="poster">
<header class="header"><div class="brand"><div class="eyebrow">GlobalSouthAI · NeurIPS 2026 Affinity Event</div><img src="UNIVERSITY" alt="University of Moratuwa"></div>
<h1>Does Statutory Structure Help?<span>Retrieving Every Indispensable Provision for<br>Sri Lankan Conveyancing Scenarios</span></h1>
<p class="authors">Himath Dhanapala · Praveen De Silva · Lahiru Dilshan · Nisansa de Silva</p><p class="affiliation">Department of Computer Science & Engineering · University of Moratuwa, Sri Lanka</p></header>
<main class="columns">
<div class="column left">
<section><div class="label"><b>01</b> The problem</div><h2>Relevant provisions can still leave an incomplete answer.</h2>
<p>A conveyancing question may turn on several provisions at once: the operative rule, the definition it relies on and an exception that decides the case. Retrieving only part of that bundle can produce an answer that looks grounded but is incomplete.</p>
<p>The paper’s motivating scenario asks whether a notary may attest a deed outside their judicial zone. The required bundle spans territorial authority, responsibilities when two notaries participate and valid notarial execution.</p>
<p class="emphasis">Does statutory structure help retrieve every indispensable section?</p></section>
<section class="metric"><div class="label"><b>02</b> The metric</div><h2>Credit the complete bundle.</h2>
<p>Complete-indispensable recall at 20 (C@20) gives a question credit only when every proposed indispensable section appears in its first 20 retrieved sections.</p>
<div class="formula">C@20(q) = 1 if G(q) ⊆ Top20(q);<br>otherwise 0.</div>
<p class="small">G(q) is the proposed indispensable set. Extra retrieved sections are allowed. Question scores are averaged within each legal matter, then across matters.</p></section>
<section><div class="label"><b>03</b> The corpus</div><h2>Build the statutory map.</h2>
<p>Law College conveyancing course tables guide the selection of 52 principal enactments. We collect 60 amending Acts as separate source documents. Sections are the retrieval and scoring unit.</p>
<div class="stats"><div><strong>4,557</strong><span>sections</span></div><div><strong>17,854</strong><span>sub-section provisions</span></div><div><strong>6,346</strong><span>typed edges</span></div></div>
<figure><img src="CORPUS" alt="Syllabus-guided selection, statutory corpus and retrieval representations"><figcaption>Fig. 1 · The deterministic build produces a section index and typed graph. Edges encode definitions, exceptions, qualifications, procedures, cross-references and amendments.</figcaption></figure>
<p class="small" style="margin-top:4mm">Relations are heuristically typed and structurally checked. These checks do not establish legal indispensability.</p></section>
<section><div class="label"><b>04</b> The benchmark</div><h2>From exam scenarios to proposed evidence.</h2>
<p>Sixteen Sri Lanka Law College examination papers supply the scenario questions. A research agent proposes indispensable, supporting and background provisions with statutory excerpts. A second agent checks citations, temporal applicability and omissions, including along corpus edges.</p>
<div class="stats two"><div><strong>50 questions</strong><span>in 40 matters · scored benchmark</span></div><div><strong>40 questions</strong><span>in 32 matters · test split</span></div></div>
<p>Development uses 10 questions in eight matters. Questions sharing a fact pattern stay together across splits and bootstrap samples. Only statute-only questions with governing text in the frozen corpus are scored.</p>
<div class="status"><strong>Provisional reference labels.</strong> Automated agreement is not legal validation. Three independent attorney ratings are pending.</div></section>
</div>
<div class="column right">
<section><div class="label"><b>05</b> The comparison</div><h2>Seven retrievers, one completeness test.</h2>
<p>All seven systems receive the same scenario query and section index. We compare flat retrieval, Act-to-section routing and typed-edge expansion.</p>
<figure><img src="RETRIEVAL" alt="Independent statutory retrieval systems and complete-indispensable recall, exact user-supplied figure"><figcaption>Fig. 2 · Each system returns its own ranking. The typed graph enters S7’s expansion stage; the proposed indispensable bundle is a separate input to the metric. Attorney validation remains pending.</figcaption></figure>
<p class="small" style="margin-top:4mm">S7 routes to Acts, retrieves seeds, expands typed edges, filters by scenario date and reranks. Hyperparameters are selected on development matters.</p></section>
<section><div class="label"><b>06</b> Main result</div><h2>No demonstrated complete-recall gain.</h2>
<table><thead><tr><th>Retriever</th><th>R@20</th><th>C@20</th></tr></thead><tbody>
<tr><td>BM25</td><td>0.491</td><td>0.281</td></tr><tr><td>Field-weighted BM25</td><td>0.482</td><td>0.281</td></tr><tr><td>Dense</td><td>0.379</td><td>0.188</td></tr>
<tr class="focus"><td>Hybrid BM25F + dense</td><td>0.546</td><td>0.344</td></tr><tr><td>Hybrid + cross-encoder</td><td>0.413</td><td>0.234</td></tr><tr><td>Hierarchical Act → section</td><td>0.496</td><td>0.375</td></tr><tr class="focus"><td>Hierarchical + typed expansion</td><td>0.480</td><td>0.312</td></tr>
</tbody></table><p class="small">R@20 measures the share of indispensable sections found; C@20 requires all of them. Hierarchical retrieval has the highest observed C@20.</p>
<div class="ci"><strong>Structure-aware − hybrid: −0.031</strong><br>95% paired matter-bootstrap interval:<br>[−0.156, +0.078] · includes zero</div>
<p class="small">Matter-macro means against proposed labels; 2,000 bootstrap resamples. The difference is uncertain; this does not establish equivalence.</p></section>
<section><div class="label"><b>07</b> Error diagnosis</div><h2>Most misses lacked a one-hop path.</h2>
<div class="diagnosis">2 / 114 <span>misses reachable from retrieved seeds</span></div>
<p>Only two missed indispensable sections were reachable by one typed edge from any retrieved seed. Definition edges dominate the graph (3,780 of 6,346); most proposed dependencies lack a one-hop link from the seeds.</p>
<p class="small">This diagnosis motivates richer legal relations and better seed retrieval. Those alternatives remain untested here.</p></section>
<section><div class="label"><b>08</b> Limits and next steps</div><h2>Validate, then re-measure.</h2>
<p>Three independent attorneys will rate the proposed labels. Review may change the indispensable sets, scores and system rankings.</p>
<p class="small">The test is small and limited to statute-only questions in a frozen corpus. Temporal filtering uses insertion years rather than full version histories. Answer generation is not evaluated.</p>
<p class="emphasis">Complete legal support requires every indispensable provision.</p></section>
</div></main>
<footer class="footer"><div><h3>Paper · evaluation code · provisional benchmark</h3><a href="https://draftly-lk.github.io/draftly-research/">draftly-lk.github.io/draftly-research</a>
<p>Paper: <a style="font-size:14pt" href="https://openreview.net/forum?id=OEcYX02jD9">openreview.net/forum?id=OEcYX02jD9</a> · Agent-produced labels; attorney validation pending.</p>
<p class="refs">Context: Cormack et al. (2009), Reciprocal Rank Fusion; Lee et al. (2025), KoBLEX. Full references in the paper.</p></div><a href="https://draftly-lk.github.io/draftly-research/"><img src="QR" alt="QR for paper, code and benchmark"></a></footer>
</article></div><script>
const poster=document.querySelector('.poster'),stage=document.querySelector('.stage');let fitted=true;
function fit(){fitted=true;const s=Math.min((innerWidth-32)/poster.offsetWidth,(innerHeight-100)/poster.offsetHeight);poster.style.transform=`scale(${s})`;stage.style.width=poster.offsetWidth*s+'px';stage.style.height=poster.offsetHeight*s+'px'}
function actual(){fitted=false;poster.style.transform='none';stage.style.width=poster.offsetWidth+'px';stage.style.height=poster.offsetHeight+'px'}addEventListener('resize',()=>{if(fitted)fit()});fit();
</script></body></html>'''

assets = {'UNIVERSITY': 'University_of_Moratuwa_logo.png',
          'CORPUS': '01-syllabus-guided-corpus.png',
          'RETRIEVAL': '01-retrieval-evaluation.png', 'QR': '01-project-qr.png'}
for token, name in assets.items():
    html = html.replace('src="' + token + '"', 'src="' + image(name) + '"')
(ROOT / 'poster.html').write_text(html, encoding='utf-8')
(ROOT / 'poster-assets' / 'asset-manifest.json').write_text(json.dumps({
    k: {'source': v, 'sha256': hashlib.sha256((ROOT / v).read_bytes()).hexdigest()}
    for k, v in assets.items()}, indent=2), encoding='utf-8')
print('Built two-column poster:', ROOT / 'poster.html')
