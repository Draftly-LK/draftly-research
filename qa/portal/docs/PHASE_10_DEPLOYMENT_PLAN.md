# Phase 10 deployment plan (Firebase Spark)

| Field | Value |
| --- | --- |
| Status | Conditionally approved 2026-12-06; corrected in Phase 10A. Code for §2.3 is built and tested locally. No Firebase project, billing account, OAuth client, secret or GitHub environment exists. |
| Date | 2026-12-06 |
| Baseline | `ARCHITECTURE.md` (ADR-001 Spark, ADR-012 operations), `docs/guides/deployment.md`, `docs/guides/backup-and-restore.md`, `LEGAL_OPEN_QUESTIONS.md`, `PHASE_09_REPORT.md` |
| Documentation check | Firebase and Google Cloud pages read on 2026-12-06 (§13). Items marked "unverified" were not confirmed on an official page. |

## 1. Summary

- **Shape:** Firebase Hosting, Cloud Firestore (one database) and Firebase
  Authentication with Google sign-in, all on the no-cost Spark plan. There
  are no Cloud Functions, Cloud Storage, App Engine or paid services. The
  operator CLI runs from a trusted workstation, as it does today.
- **Two projects:**
  - **Staging:** the controlled verification project that ADR-012 §14.3
    requires. Synthetic data only: synthetic test accounts and reviews, and
    the QA question set that is already public in this repository
    (approved by the project lead on 2026-12-06). No client documents, no
    real reviewer identities and no research results.
  - **Production:** used only after staging passes and the approvals in
    §12 are recorded.
- **Expected cost:** USD 0. With no billing account attached, exceeding a
  Spark quota stops that product for the rest of the month. It does not
  charge. That outage is the main operational risk (§9).
- **Blocking before production data:**
  - the privacy notice and retention rules (LQ-08)
  - the project owner (OQ-02)
  - the Firestore region (D6)
  - the backup key custodian (D12/R13)
  - the logo and hero image licences (D10)
- **Code changes:** §2.3 lists each change and its status (Phase 10A).

## 2. Hosting and deployment plan

### 2.1 What is deployed

| Part | Source | Deploy command |
| --- | --- | --- |
| Web app | `frontend/dist` (Vite build) | `firebase deploy --only hosting --project <alias>` |
| Security rules | `firebase/firestore.rules` | `firebase deploy --only firestore:rules --project <alias>` |
| Composite indexes | `firebase/firestore.indexes.json` | `firebase deploy --only firestore:indexes --project <alias>` |

The `--only firestore:rules` and `firestore:indexes` targets are the
standard Firebase CLI syntax. They are not quoted on the pages read for
this plan, so a dry run on staging confirms them first.

`firebase.json` already serves the single-page app:

- every path rewrites to `index.html`
- source maps are excluded
- the security headers are set
- `index.html` is `no-cache`; hashed `/assets/**` files are immutable for a year

Firebase documents `hosting.headers` as supported; no page restricts
headers by plan.

### 2.2 Release order

1. Rules and indexes first, then wait for propagation. Rules take
   "several minutes to fully propagate" (§13). Index builds are checked in
   the console until they show "Enabled".
2. Hosting second, so a new client never runs against old rules.
3. A rules change that tightens access is deployed in the same release
   window as the client that needs it, and verified with the checklist in
   §11 before reviewers are told.

### 2.3 Code and configuration changes

| Change | Status (Phase 10A) | Where |
| --- | --- | --- |
| Live mode only with `VITE_FIREBASE_MODE=live` and a validated `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_APP_ID` (optional `VITE_FIREBASE_CUSTOM_DOMAIN`). Emulator mode stays the default and still refuses any non-`demo-` project. Emulators connect only in emulator mode; mixing the two is refused. | Built; F-U1 tests | `frontend/src/lib/firebase-config.ts`, `firebase.ts` |
| `authDomain` is the serving host when it is one of the project's domains (`web.app`, `firebaseapp.com`, custom), otherwise `firebaseapp.com` (§4.3) | Built; F-U1 tests | `firebase-config.ts` (`authDomainFor`) |
| Operator CLI on a live project only with `--live --confirm-project <id>`, the ID listed in `.firebaserc`, and no emulator variable set. Credentials from Application Default Credentials. `demo-seed` is always emulator-only. | Built; T21 tests | `scripts/src/lib/guard.ts`, `cli.ts` |
| Backup reads every document at one server `readTime` in a read-only transaction; the manifest records it (§10.1) | Built; T13 test | `scripts/src/lib/firestore.ts`, `backup.ts` |
| `.firebaserc` aliases `staging` (`draftly-qa-portal-staging`) and `production` (`draftly-qa-portal`); IDs are proposals until §3 is approved | Added | `qa/portal/.firebaserc` |
| Deploy workflow (§7) and Playwright trace upload on CI failure | Added; not run (no project or GitHub environment) | `.github/workflows/portal-deploy.yml`, `portal-ci.yml` |
| Confirm the CSP against real Google sign-in. In the emulator, the Google script's `apis.google.com/js/gen_204` request was blocked by `connect-src`. That request is telemetry; adding `https://apis.google.com` to `connect-src` is decided only after staging shows whether real sign-in needs it. | NFR-12; keep the CSP as narrow as possible | `firebase.json`, `frontend/security-headers.ts` |

## 3. Production Firebase project configuration

| Setting | Proposal | Decision owner |
| --- | --- | --- |
| Owning Google account | A Draftly or university-authorised Google account (not RAD, not personal); at least two owners from that organisation | OQ-02 |
| Project IDs | `draftly-qa-portal-staging` and `draftly-qa-portal` (proposal; IDs are permanent and public in URLs) | OQ-02 |
| Plan | Spark; no billing account linked | Team (ADR-001) |
| Firestore edition and mode | Standard edition, Native mode, the single free `(default)` database | Engineering |
| Firestore location | `asia-south1` (Mumbai) is the nearest listed region to Sri Lanka. That is a distance judgement, not a Firebase recommendation. The location can never be changed, and it must satisfy LQ-08 hosting-region requirements. | D6 with LQ-08 |
| Authentication | Google provider only; no email/password; Identity Platform not enabled (it adds a 3,000 daily-active-user cap on Spark and is not needed) | Engineering |
| Hosting | Default site; release retention limited (for example the last 10 releases) because old releases count toward the 10 GB storage | Engineering |
| Custom domain | Optional (OQ-04). Included on Spark with managed SSL. Without one, reviewers use `<project>.web.app`. | OQ-04 |
| Members and roles | Owners: two named people. Operator: Firebase Admin on staging; production operator access granted per task. Admins of the portal itself are portal users with the claim (§6), not cloud project members. | OQ-02 |
| App Check | Not in the first release. It is a no-cost product, but reCAPTCHA Enterprise is free only to 10,000 assessments a month, and whether it works without billing is unverified. Revisit if abuse appears. | Engineering |

Before the production project is created, check whether the owning
account already has a "location of default Google Cloud resources" that
would fix the Firestore location.

## 4. Real Google authentication

### 4.1 Steps (staging first, then production)

1. Firebase console > Authentication > Sign-in method > Google: enable it,
   and set the project support email to a team mailbox.
2. Google Auth Platform (the OAuth consent screen):
   - user type External, unless every reviewer is in one Workspace
     organisation
   - app name "Draftly Research"
   - support and developer contact emails set to team addresses
   - scopes limited to `openid`, `email` and `profile`
3. Publishing status:
   - **Staging:** keep "Testing", which is limited to 100 listed test
     users, and add the test accounts.
   - **Production:** set "In production". With only basic scopes, full
     app verification is not required (§13).
   - **Logo:** showing a logo on the consent screen needs brand
     verification, which needs a homepage on a domain verified in Search
     Console. The first release ships without a consent-screen logo,
     unless a custom domain exists.
4. Authorised domains: confirm that `<project>.web.app` and
   `<project>.firebaseapp.com` are listed (expected defaults, unverified),
   and add the custom domain if there is one. Remove `localhost` from
   production.
5. OAuth client: add `https://<serving-domain>/__/auth/handler` to the
   authorised redirect URIs for every domain that serves the app (§4.3).

### 4.2 Accounts

- Reviewers sign in with the Google account the research team invited.
  The first sign-in creates a pending account. An admin approves it in
  the portal and gives it a pseudonym (already built).
- Test accounts on staging are dedicated Google accounts with no client
  data, named in the verification report by pseudonym only.

### 4.3 Redirect sign-in and storage partitioning

The portal uses a pop-up first and falls back to a redirect when the
pop-up is blocked. Firebase's redirect best-practices page says:

- an app on a `firebaseapp.com` subdomain is not affected by browser
  third-party storage partitioning
- an app on a `web.app` subdomain or a custom domain is affected (Chrome
  115+, Firefox 109+, Safari 16.1+)

Option 1 on that page is to set `authDomain` to the serving domain and
register its `/__/auth/handler` redirect URI. This plan uses Option 1
(§2.3), so the fallback works on every domain Hosting serves. Staging
verifies both pop-up and redirect in Chrome, Firefox, Edge and Safari.

## 5. Firestore rules and indexes

1. CI must be green on the commit to deploy: rules tests, headroom test
   (at least 20%), and the full suite.
2. `firebase deploy --only firestore:rules,firestore:indexes --project staging`
3. Wait several minutes for propagation, then:
   - run the rules smoke suite with the real client SDK (T1 to T11 cases)
   - confirm that the deployed rules equal the committed file
   - check the headroom
4. Repeat on production in a quiet window, then run §11 items 1 to 4.
5. Indexes: a deploy never deletes unknown indexes unless forced, so an
   index removed from the file is deleted by hand after the client
   release that stopped using it.

Rollback: redeploy the rules and indexes files from the previous release
tag. The console keeps the rules history for comparison. Rules rollback
does not change data.

## 6. Research dataset import and first administrator

### 6.1 Dataset import

1. `npm run ops -- dataset prepare --out <dir>`: build the artifact from
   the research pipeline, outside the Git work tree.
2. On staging: `dataset import`, then `dataset verify`, using the public
   QA question set (approved for staging). Record the measured reads and
   writes.
3. On production, outside review hours (proposed 02:00 Asia/Colombo):
   `dataset import`, then `dataset verify`.

Cost: an import is about 4,960 writes (25% of the 20,000 daily writes) and
a verification about 9,900 reads (20% of the 50,000 daily reads). Import
and verify on different days if review activity is high. A second import
of the same version is refused if the artifact differs.

### 6.2 First administrator

1. The person signs in to the portal once with Google, which creates a
   pending account.
2. The operator runs
   `npm run ops -- admin grant --project <alias> --email <email> --approve-pending --live --confirm-project <id>`.
   On a new project no admin exists to approve the pending account, so
   `--approve-pending` approves it (pending to active, audited as an
   operator approval) and sets the custom claim and `adminRole` in the same
   transaction. The flag is refused once any admin exists; later admins are
   approved in the portal first, then granted without the flag. Used on
   staging on 2026-12-07.
3. The person signs out and in again, or waits for the token refresh, so
   the claim reaches the client. New claims arrive on the next sign-in,
   the next token refresh or a forced refresh.
4. Check: the admin pages open, the audit history shows the grant, and a
   reviewer account still gets "access denied" on `/admin`.

At least two admins should exist, so that one can act when the other is
unavailable. Admins approve reviewers in the portal; the operator never
edits user documents by hand.

## 7. GitHub Actions CI/CD

Keep `portal-ci.yml` as the quality gate. Add one deploy workflow:

| Trigger | Job | Target |
| --- | --- | --- |
| Pull request | Existing checks only; no cloud credentials | none |
| Manual `workflow_dispatch` with input `staging` | Build, deploy rules, indexes and Hosting | staging |
| Push of a release tag `portal-v*`, plus a manual approval in a GitHub `production` environment with required reviewers | Build, deploy rules, indexes and Hosting | production |

Design choices:

- Deploys never run on pull requests or forks, and never automatically on
  a push to `main`.
- No preview channels in the first release. They would need the CI
  account to edit Authentication's authorised domains so preview URLs can
  sign in.
- Run `firebase-tools` (pinned, already a dev dependency) directly
  instead of `FirebaseExtended/action-hosting-deploy`:
  - The action needs a JSON key and only deploys Hosting.
  - The same CLI then deploys rules and indexes.
  - `firebase init hosting:github` is not used, because the service
    account it creates gets broader roles (Auth admin, Functions
    developer and others) than this pipeline needs.
- Pin every action by commit SHA, as `portal-ci.yml` already does.

CI identity (least privilege, one service account per project):

- `roles/firebasehosting.admin`
- `roles/firebaserules.admin`
- `roles/datastore.indexAdmin`
- `roles/serviceusage.serviceUsageConsumer` (expected to be needed for
  CLI API calls; confirm on staging)

The account has no Firestore data access and no Auth admin.

Credentials: prefer Workload Identity Federation (`google-github-actions/auth`)
with Application Default Credentials, which the Firebase CLI docs
recommend for CI. Whether every CLI deploy target works under WIF is
unverified, so staging tests it. If it fails, fall back to a JSON key for
the CI account, stored as an environment secret on the `production`
environment and rotated every 90 days. R8 (organisation policy blocking
key creation) is checked at the same time.

The operator CLI does not run in CI. The Admin SDK does not support WIF
(google-github-actions/auth documentation), and data operations stay
manual.

## 8. Environment variables and secrets

| Item | Secret? | Where it lives |
| --- | --- | --- |
| Firebase web config (`apiKey`, `projectId`, `authDomain`, `appId`) | No. Firebase documents API keys as public by design. The key is restricted to Firebase APIs automatically; review its API and application restrictions in the Cloud console. | GitHub environment variables (`vars`), passed to the build |
| CI deploy identity | Yes | WIF provider and service account names (not secret), or a JSON key as a GitHub environment secret |
| Operator credentials (Admin SDK) | Yes | Operator workstation only, `0600`, outside every Git work tree; ADC with the operator's own Google account preferred over a key file |
| Backup encryption key | Yes | Key custodian plus a sealed second copy (D12/R13); never in GitHub |
| Auth export files and Firestore backups | Yes (contain emails) | Encrypted, in two team-controlled locations outside Git |

The existing `secret:scan` gate stays in CI. No `.env` file with real
values is committed. `GEMINI_API_KEY` and `NVIDIA_API_KEY` from the
research side are unrelated to the portal and are never given to it.

## 9. Free-tier quotas and expected cost

Spark limits from the pricing and quota pages (§13):

| Product | Limit | Expected use (pilot: 10 reviewers, 15 questions a day) | Headroom |
| --- | --- | --- | --- |
| Firestore reads | 50,000 per day | See the daily budget below: about 17,000 to 35,000 on a normal day, up to about 42,000 if document listing is billed | Normal: comfortable to tight. Import day: over the limit in the heavy case |
| Firestore writes | 20,000 per day | About 3,500 to 12,500 from reviewers; an import adds about 4,960 | Normal: comfortable to moderate. Import day: up to about 17,500 (87%) |
| Firestore deletes | 20,000 per day | Near 0 | Large |
| Firestore storage | 1 GiB | Dataset of about 5,000 documents plus reviews; well under 100 MB expected (estimate) | Large |
| Firestore egress | 10 GiB per month | Small; reads are short documents | Large (estimate) |
| Hosting storage | 10 GB | About 2 MB per release without source maps; retention limited | Large |
| Hosting transfer | 360 MB per day on the pricing page; 10 GB per month on the Hosting quota page | First visit about 0.6 to 0.8 MB (424 KB compressed scripts and styles, fonts, one hero image); later visits mostly cached | About 450 first visits a day; large for 10 reviewers |
| Authentication | Google sign-in at no cost on Spark without Identity Platform | 10 to 20 accounts | Large |

Daily read budget (pilot of 10 reviewers; estimates, to be measured on
staging):

| Source | Reads per day | Basis |
| --- | --- | --- |
| Reviewer sessions and saves | 10,000 to 28,000 | ARCHITECTURE §15, provisional to heavy editing |
| Admin pages and `count()` tiles | About 500 | Estimate; aggregation reads are small |
| Daily backup | About 6,600, up to about 13,200 | One read per document: about 4,957 dataset documents plus about 1,650 users, assignments, reviews and audit events, plus 1 for the read time. Up to double if `listDocuments` is billed per document returned (R16, unmeasured). |
| Backup `verify`, Auth export, restore drill | 0 | `verify` works on the encrypted file offline; Auth export does not read Firestore; the drill restores into the emulator |
| Total, normal day | About 17,000 to 35,000 (up to about 42,000) | 34% to 70% (up to 84%) of 50,000 |
| Dataset import day: add `dataset verify` | About 9,900 more | Heavy case would exceed 50,000 |

Rules that follow:

- Import and verify a dataset on a day with no review activity, and skip
  that night's backup (take one straight after the verification instead).
- The dataset versions do not change after import. Excluding them from
  the daily backup and backing each version up once would cut the daily
  backup to about 1,650 reads. That needs a collection filter in the
  backup command, which is not built; decide after staging measures R16.

What happens at a limit:

- **Firestore:** daily quotas reset around midnight Pacific (13:30 or
  14:30 Asia/Colombo).
- **Conflicting statements:** the pricing-plans page says usage of the
  exceeded product is "shut off for the remainder of that month". R1
  (daily or month-long cut-off) stays open until Firebase support
  confirms how the two statements fit together; it is not tested by
  exhausting a project.
- **Hosting:** over storage blocks deploys; over transfer disables the
  site after a short grace period until the next month.

Cost: USD 0 per month. No billing account means no charges and no budget
alerts; budget alerts need Blaze and do not cap use anyway.

Monitoring (manual, no new services):

- The operator checks the Firestore and Hosting usage dashboards daily
  during the pilot, and after each import.
- The portal already shows a "Daily usage limit" message when Firestore
  refuses for quota.
- Pause point: at 70% of daily reads or writes on two consecutive days,
  revisit autosave cadence and admin dashboard use before scaling past
  OQ-01's numbers.

If the pilot grows beyond Spark, moving to Blaze is a separate decision
with a budget owner. It is not part of this plan.

## 10. Backup, rollback and recovery

### 10.1 Backups (Spark-compatible)

Managed export and import, scheduled backups and point-in-time recovery
all need Blaze, and so does any new Cloud Storage bucket. The portal
therefore uses its own operator backup, which is already built and tested
against the emulator:

1. Daily at 02:00 Asia/Colombo (outside review hours), from the operator
   workstation:
   - `backup` with point-in-time reads (§2.3, below)
   - `verify` straight after
   - `firebase auth:export`, encrypted the same way and stored with the
     backup
2. Each backup reads every document once: about 6,600 reads, up to about
   13,200 if listing is billed (§9). Measure on staging.
3. Point-in-time consistency on Spark (verified 2026-12-06):
   - Without point-in-time recovery (which needs billing), Firestore
     serves reads "at any microsecond-granularity timestamp within the
     past hour" (Firestore PITR page; the `runQuery` reference says the
     same for `readTime`).
   - The backup takes the server's read time from one empty query, then
     reads every document at that time in a read-only transaction, and
     stops with `READ_TIME_EXPIRED` if it runs past 55 minutes. About
     6,600 documents take far less than that.
   - Limits: collection and document listing cannot use a read time.
     Documents created after the read time are listed but read as
     missing, and are left out. A document deleted after the read time
     and before it is listed would be missed; the portal does not delete
     documents in normal use.
   - Tested against the emulator (T13: a later edit and a later document
     are not seen). The real service is checked on staging (§11).
4. Retention proposal (needs team approval, NFR-10): 14 daily and 8 weekly
   backups in two team-controlled locations outside Git.
5. A weekly restore drill into the emulator compares hashes and records
   the restore time.

### 10.2 Rollback

| What | How | Data effect |
| --- | --- | --- |
| Hosting | Firebase console > Hosting > Release history > Rollback, or redeploy the previous tag | None |
| Rules and indexes | Redeploy the files from the previous tag | None |
| Data | Restore from a verified backup into an empty database (the restore refuses a non-empty one) | Loses changes after the backup time; announce to reviewers first |

### 10.3 Recovery scenarios

Recovery steps are in ADR-012 §14.2:

- lost reviewer account: `relink`
- compromised reviewer or admin
- accidental suspension
- lost backup key
- project loss

Restoring into a different project depends on UIDs surviving
`auth:export` and `auth:import`, which staging verifies (R14). Until
then the restore refuses a different project.

## 11. Production verification checklist

Staging runs the full ADR-012 §14.3 checklist with synthetic data and
records the evidence in `CLOUD_VERIFICATION_REPORT.md`. Production then
runs this shorter list after each release:

1. Rules deployed equal the committed file; indexes show "Enabled".
2. Hosting serves the release's build ID; security headers present on `/`,
   `/sign-in` and a deep link; no source maps served.
3. Real Google sign-in by pop-up in Chrome, Firefox, Edge and Safari; a
   redirect sign-in once (pop-up blocked); no CSP violations in the
   console.
4. A new account arrives as pending and cannot read any review data.
5. An admin approves a test reviewer, assigns one question, the reviewer
   saves a draft, reloads, and submits; the admin overview counts
   reconcile.
6. Suspension takes effect on the reviewer's next request; `admin revoke`
   ends admin access at once.
7. Usage dashboard shows the expected reads and writes for steps 3 to 6.
8. Backup, verify and Auth export succeed the same day.
9. The landing page makes no Firestore or Google request before sign-in
   (F-E1 equivalent, checked in browser devtools).
10. Rollback rehearsed once on staging before the first production
    release.

## 12. Approvals outstanding

| ID | Item | Owner | Blocks |
| --- | --- | --- | --- |
| LQ-08 | Privacy notice, consent, retention, who may see identities, hosting region, ethics | Research lead and institution | Any real reviewer signing in; the landing page placeholder must be replaced |
| OQ-02 | Cloud project owner account (Draftly or university-authorised, not RAD), OAuth branding owner, backup owner, admin provisioning, incident response | Team | Creating either project |
| D6 | Firestore region (permanent) | Team, with LQ-08 | Creating either project |
| D12 / R13 | Backup key custodian and sealed second copy | Research lead | Production data |
| D10 | Use of the Draftly logo mark (now in the UI) | Draftly platform owner | Production release with the logo |
| Hero image | Licence or source of the law photograph on the landing and sign-in pages (not recorded) | Project lead | Production release with the image |
| OQ-01 | Reviewer count, pilot length, assignment policy | Team | Quota sign-off (§9) |
| OQ-03 | Acceptable downtime; fallback if quota runs out | Team | Pilot start |
| OQ-04 | Domain (custom or `web.app`), invitations | Team | OAuth branding (§4.1) |
| NFR-10 | Backup schedule and retention | Team | Production data |
| LQ-09 | Public Git exposure of agent labels; wording in the research protocol | Research lead | Pilot protocol |
| LQ-01 to LQ-07 | Annotation semantics and methodology | Research and legal leads | Pilot (v1 kept until decided) |
| R1 | Confirmation from Firebase whether exceeding a quota stops the product for the day or the month | Operator | Pilot sign-off |
| Staging dataset | Decided 2026-12-06: the public QA question set may be imported into staging; everything else in staging is synthetic | Project lead | Closed |
| Phase 10 go-ahead | Approval of this plan, then separate approvals for each of: creating staging, creating production, the first production deploy | Project lead | Everything in this plan |

## 13. Sources checked (2026-12-06)

Most Firebase and Google Cloud pages showed "Last updated 2026-12-03". That
looks like a site-wide date, not a content change. The pricing page and the
Google support pages show no date.

| Topic | Page |
| --- | --- |
| Spark limits | <https://firebase.google.com/pricing>, <https://firebase.google.com/docs/firestore/quotas>, <https://firebase.google.com/docs/hosting/usage-quotas-pricing> |
| Quota exceeded behaviour, plans | <https://firebase.google.com/docs/projects/billing/firebase-pricing-plans> |
| Blaze-only data features | <https://firebase.google.com/docs/firestore/manage-data/export-import>, <https://firebase.google.com/docs/firestore/backups>, <https://firebase.google.com/docs/firestore/pitr>, <https://firebase.google.com/docs/storage/faqs-storage-changes-announced-sept-2024> |
| Firestore locations | <https://firebase.google.com/docs/firestore/locations> |
| Google sign-in, redirect | <https://firebase.google.com/docs/auth/web/google-signin>, <https://firebase.google.com/docs/auth/web/redirect-best-practices> |
| Consent screen and verification | <https://support.google.com/cloud/answer/15549945>, <https://support.google.com/cloud/answer/13463073>, <https://support.google.com/cloud/answer/13464321> |
| Rules deploy and Hosting releases | <https://firebase.google.com/docs/rules/manage-deploy>, <https://firebase.google.com/docs/hosting/manage-hosting-resources>, <https://firebase.google.com/docs/hosting/test-preview-deploy>, <https://firebase.google.com/docs/hosting/full-config> |
| CI | <https://github.com/FirebaseExtended/action-hosting-deploy>, <https://firebase.google.com/docs/hosting/github-integration>, <https://firebase.google.com/docs/cli>, <https://cloud.google.com/iam/docs/roles-permissions/firebaserules>, <https://cloud.google.com/firestore/native/docs/security/iam> |
| API keys, App Check | <https://firebase.google.com/docs/projects/api-keys>, <https://firebase.google.com/docs/app-check> |
| Custom claims | <https://firebase.google.com/docs/auth/admin/custom-claims> |
| Usage monitoring, budgets | <https://firebase.google.com/docs/firestore/monitor-usage>, <https://firebase.google.com/docs/projects/billing/avoid-surprise-bills> |

Not confirmed on an official page:

- the default authorised domains
- the `--only firestore:rules,firestore:indexes` syntax
- that preview channels and custom headers work on Spark (no page
  restricts them)
- that `email`, `profile` and `openid` are classed as non-sensitive
- the one-hour ID token lifetime
- whether WIF works for every `firebase-tools` deploy target
- the exact Spark quota cut-off period (R1)
