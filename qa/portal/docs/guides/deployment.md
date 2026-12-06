# Deployment preparation (Phase 10)

Nothing here has been run. Creating a Firebase project, enabling billing
and deploying all need explicit approval from the project owner.

## Before the project exists

- Decide the owner (OQ-02) and the Firestore region (D6). The region
  cannot be changed later.
- Decide the backup key custodian (R13) and the privacy notice and
  retention rules (LQ-08).

## Configuration in the repository

- `firebase.json` hosting: serves `frontend/dist`, rewrites every path to
  `index.html` (single-page app), excludes source maps, and sets security
  headers on every response: a Content Security Policy,
  `X-Frame-Options: DENY`, `nosniff`, `Referrer-Policy`,
  `Permissions-Policy`, `Cross-Origin-Opener-Policy:
  same-origin-allow-popups` (needed for the Google sign-in pop-up) and
  HSTS.
- Caching: `index.html` and routes are `no-cache`; hashed files under
  `/assets/` are cached for a year as immutable.
- The CSP allows scripts from `apis.google.com`, connections to
  Firestore, Identity Toolkit and Secure Token, and frames from
  `*.firebaseapp.com`. It was tested in Chromium and Firefox with the
  emulators, not with real Google sign-in.
- `frontend/src/lib/firebase-config.ts` refuses any non-demo project. It
  must be changed to accept the real project configuration in Phase 10.

## Free-tier facts (checked against Firebase documentation, December 2026)

- Firestore on Spark: 50,000 reads and 20,000 writes per day, reset around
  midnight Pacific time; one free database per project.
- When a Spark project exceeds a product's free quota, Firebase documents
  that the product's usage is shut off for the rest of the period. Whether
  that is the day or the month for each product is on the cloud
  checklist.
- Hosting storage and transfer limits: confirm on the current pricing page
  before deploying; not checked here.

The emulator reports none of these limits. Read and write counts in the
reports come from test meters, not from billing.

## Controlled cloud verification checklist

Run on a separate, non-production Spark project with synthetic data only.
Record the evidence in `CLOUD_VERIFICATION_REPORT.md`.

1. Deploy rules and indexes; the deployed rules equal the tested file.
2. Rules smoke suite with the real client SDK (T1 to T11 cases).
3. Rules expression headroom of at least 20% on the real service.
4. Composite indexes for the admin and reviewer queries are present.
5. Real Google sign-in: consent screen, authorised domains, same UID on
   every sign-in, pop-up works under the CSP in Chrome, Firefox, Edge and
   Safari.
6. Security headers present on every path; no CSP violations in the core
   flows.
7. Refresh-token revocation ends the session after `admin revoke`.
8. Dataset import and verify; measured read and write cost.
9. Backup at one read time, verify, restore drill, restore time recorded.
10. Auth export and import keep UIDs.
11. A scripted reviewer session's reads and writes compared with the quota
    model.
12. Quota exhaustion behaviour confirmed from documentation or support,
    not by exhausting the project.
13. The deployed bundle contains no agent assessments, keys or source
    maps.

## Rollback

Hosting keeps previous releases; roll back from the Firebase console or
CLI. Rules and indexes are rolled back by deploying the previous committed
files. Data changes are not rolled back by a redeploy: use a verified
backup.
