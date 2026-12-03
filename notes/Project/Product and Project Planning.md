# Product and Project Planning

Draftly's first product workflow focuses on land matters under Sri Lanka's Registration of Title Act. A lawyer opens a matter, gathers evidence, reviews proposed facts, works through the checklist and checks, then prepares a draft for approval. That workflow gave the corpus, OCR and retrieval work a concrete use case.

## What this repository records

| Area | Where to look |
| --- | --- |
| Scope, feasibility, requirements and architecture | `proj-docs/proj-idea/`, `proj-docs/proj-proposal/`, `proj-docs/proj-feasibilty/`, `proj-docs/SRS/`, `proj-docs/Software Architecture/` |
| Workflow breakdown, research plans and schedule | `proj-docs/project Management/`, `proj-docs/gantt/`, `proj-docs/discussions/` |
| Registration of Title Act materials | `docs/RTA_notes/README.md`, `proj-docs/project Management/Registration of Title Act Notes.md` |
| Product reference research and Draftly interface spec | `docs/product-research/harvey/` |
| Platform implementation and deployment snapshot | `final-submission/current-platform-system.md` |

## Platform boundary

The product source lives in the sibling `draftly-platform` repository. The 2026-09-29 snapshot, based on platform commit `a116a59`, describes a Next.js frontend, FastAPI backend, PostgreSQL persistence and background workers. It records implementation of intake, document review, verified facts, workflow checks, drafts, approval, research, and matter-assistant interfaces. Availability depends on the adapter and deployment settings.

In that snapshot, the hosted demo used stubbed extraction and synthetic data. Registration-ready form export was gated on legal verification of the catalogue. This vault uses the dated record for platform status. See [[Open Work and Evidence Limits]] and [[Papers and Deliverables]].
