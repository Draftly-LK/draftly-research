# Lawyer review workspace

The workspace gives a lawyer a proposed answer to check. **Question** shows the original Sri Lanka Law College exam prompt that the draft answers. **Review decision** asks the lawyer whether statutes alone can answer that question and whether to approve the draft, request changes, or mark it **Unsure**.

## How a past-paper question becomes a review

The benchmark splits past papers into individual questions. Each question carries the facts it needs from the shared scenario. Research agents draft an answer and attach passages from a fixed copy of the statute corpus. Some drafts explain which facts or legal sources are missing. [[Claude Opus Benchmark Annotations]]

The workspace build matches each draft to its exam question by question ID. It also looks up the cited provisions in the statute corpus. The local server gives the browser the same question, draft, and statute text for each review. [Workspace build script](../../qa/application/build.py)

## What the lawyer sees and records

The **Scenario** and **Question** show the exam facts and prompt. **Facts added by the research team** appears when the draft uses extra facts. The lawyer can check whether those facts are supported and whether they affect the answer. The **Proposed answer** gives the issue, rule, application, and conclusion.

The lawyer checks the reasoning against the scenario. In **Cited provisions**, the lawyer can open a citation to read the full section and any recorded amendments. This helps the lawyer check which wording applies on the scenario date. **Essential** means removing a provision would leave a required step unsupported or could change the conclusion. **Supporting** means it helps explain a step that already has enough support. **Not needed** means it supplies context alone or has no bearing on the question.

**Suggest a change** records a correction beside an answer part or citation. **Add missing authority** records what an omitted source needs to support. The exact citation is optional. The workspace shows the research agents' notes after submission.

The final verdict is about the draft as a whole. **Approve** requires a relevance label for every citation and no outstanding missing authority. **Needs changes** requires a note or a suggestion. **Unsure** requires a note explaining what remains open. For either of those last two verdicts, the lawyer can leave a citation unlabeled by adding a note beside it. The form also records **Yes**, **No**, or **Unsure** for whether statutes alone can answer the exam question. [Review form and validation](../../qa/application/review.js)

## An example from the first review

In `M001-Q01`, the original exam question asks the candidate to draw up the pedigree of title for the Flower Road property. The proposed answer traces the chain in prose. It starts with Gamini Perera, follows the gift to Suresh, and follows the later inheritances to the people named as the present owners.

The lawyer checks each transfer and the claimed ownership shares against the facts and sources. One concrete point to check is how the two life interests ended. The draft itself flags that it relies on Roman-Dutch law for those steps and that the relevant rule sits outside the statute corpus. The lawyer can flag the missing authority in the form. If the answer also needs a pedigree diagram to satisfy the exam prompt, the lawyer can request one using **Suggest a change**. [Original question and scenario](../../data/evaluvation/statutory-qa-v1/candidates/matters/M001.json)

### What issue, rule, application, and conclusion mean

These are the four parts of the proposed answer. One step in the pedigree shows how they fit together.

| Part | What it does | Example from the draft |
| --- | --- | --- |
| **Issue** | States the legal question the answer needs to resolve. | Who inherited the property when Suresh died? |
| **Rule** | States the legal principle and identifies its source. | The draft cites section 22 for the rule that a surviving spouse inherits half of the estate. |
| **Application** | Shows how the rule works with the facts in the scenario. | Suresh died without a will. Kanthi was his surviving spouse, so the draft applies the half-share rule to her. |
| **Conclusion** | Gives the result that follows from the reasoning. | The draft concludes that Kanthi inherited half at Suresh's death. The full conclusion also accounts for later inheritances. |

If the cited section is wrong, flag the **Rule**. If the draft gets a family relationship or the calculation wrong, flag the **Application**. If the final list of owners leaves someone out, flag the **Conclusion**.

## What happens after a review

The browser saves edits under the assigned reviewer ID for the draft and corpus versions on screen. **Submit review** validates the form and locks the review in that browser. **Export** downloads the reviewer's work as JSON or CSV. The file includes both submitted reviews and edited drafts. The submission timestamp distinguishes the two.

The export identifies the reviewer, matter, question, draft version, and corpus version. That gives the research team the information needed to reconcile corrections against the same material the lawyer saw. The browser writes a local file. Benchmark approval is a separate step, and the repository documents the import step as pending. [[Benchmarks and Lawyer Review]] · [Benchmark approval notes](../../data/evaluvation/statutory-qa-v1/README.md)

The paper plans independent review by three attorneys. It requires two of the three to agree on each indispensable provision and on whether statutes alone suffice. Disagreements go to adjudication. A single **Approve** in the workspace records one lawyer's verdict. [Planned validation protocol](../../final-submission/research-paper/neurips_2026.tex)

The local workspace starts with `python qa/application/build.py --serve` from the repository root. [Local review workspace](http://127.0.0.1:8767/) · [Setup and reviewer ID instructions](../../qa/application/README.md)
