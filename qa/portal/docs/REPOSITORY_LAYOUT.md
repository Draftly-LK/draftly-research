# Repository layout proposal — Phase 02 input

Status: proposed, subject to architecture and security feasibility approval. This does not override the SRS.

Keep `qa/application/`, `qa/data/` and `qa/references/` intact. Scope the new portal to `qa/portal/`. Prefer `frontend/` for the React/Vite app, `firebase/` for Firestore rules, indexes and emulator rule tests, `scripts/` for trusted data import/export/backup operations, `tests/` for end-to-end tests, and `docs/` for specifications. Keep `firebase.json` at the portal root; configure paths relative to that root (including `frontend/dist` for Hosting). Use the existing root `.github/workflows/` for CI if approved later. Do not create empty directories or install tooling solely to match the proposal. Preserve the existing Python build workflow and inspect the root `CLAUDE.md` and other applicable repository conventions first.

No separate custom backend is assumed on Spark. If secure enforcement of all SRS validation rules cannot be demonstrated using Firestore, document a simpler trusted alternative and its cost, then seek approval before adding a backend or switching providers. Use only synthetic fixtures for the isolated local POC; keep privileged credentials and reviewer data out of Git and out of public hosting assets. Never place restricted agent notes in the frontend bundle. Do not create a cloud project or enable billing during Phase 02.

References: https://firebase.google.com/docs/hosting/full-config ; https://firebase.google.com/docs/emulator-suite/install_and_configure ; https://firebase.google.com/docs/functions/get-started ; https://vite.dev/guide/static-deploy.html
