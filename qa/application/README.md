# Local lawyer review

From the repository root, run `python qa/application/build.py --serve` and open
`http://127.0.0.1:8767/`. The build reads the 144 question drafts and frozen
statutory corpus, then serves the generated files from `qa/application/dist`.
Use `--port` to choose a different port. Run `build.py` without `--serve` to
generate the bundle without starting a server. Use the server URL to review.
Opening `index.html` directly blocks access to the question and citation data.

Set an assigned reviewer ID and choose a question. Reviews save in the current
browser under that ID. Export JSON or CSV before switching browsers or clearing
site storage. The reviewer ID separates local drafts and provides no
authentication. Each lawyer should use a separate browser profile or device
for an independent review.
