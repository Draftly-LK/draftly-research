# Firebase console setup (manual steps)

Do these steps only after the project configuration is approved
(`PHASE_10_DEPLOYMENT_PLAN.md` §3 and §12). Do staging first, run the
staging checks, then repeat for production. Never add a billing account.

Values below use the staging IDs. For production, use
`draftly-qa-portal` and the `production` GitHub environment.

## 1. Create the project

1. Sign in with the Draftly or university-authorised Google account (OQ-02).
2. Firebase console > **Add project** > project ID
   `draftly-qa-portal-staging`. It must match `qa/portal/.firebaserc`.
3. Google Analytics: **off**.
4. Check that the plan shows **Spark** and that no billing account is
   linked.
5. Project settings > Users and permissions: add the second owner.

## 2. Firestore

1. Build > Firestore Database > **Create database**.
2. Edition **Standard**, database ID `(default)`.
3. Location: the region approved under D6 (proposed `asia-south1`). It
   cannot be changed later.
4. Start in **production mode** (deny all). The pipeline then deploys the
   portal's rules.

## 3. Authentication with Google

1. Build > Authentication > **Get started** > Sign-in method > **Google** >
   Enable.
2. Set the project support email to a team mailbox, then Save.
3. Authentication > Settings > **Authorised domains**:
   - keep `draftly-qa-portal-staging.web.app` and
     `draftly-qa-portal-staging.firebaseapp.com`
   - add a custom domain only if one is approved
   - production only: remove `localhost`
4. Google Cloud console > Google Auth Platform (OAuth consent screen):
   - **Branding:** app name "Draftly Research"; support and developer
     contact emails set to team addresses; no logo for now (a logo needs
     brand verification)
   - **Audience:** External; staging stays in **Testing**, with the test
     Google accounts added as test users; production is set to **In
     production**
   - **Data access:** only `openid`, `email` and `profile`
5. Google Cloud console > APIs & Services > Credentials > the "Web
   client (auto created by Google Service)" OAuth client > **Authorised
   redirect URIs**: add
   - `https://draftly-qa-portal-staging.web.app/__/auth/handler`
   - `https://draftly-qa-portal-staging.firebaseapp.com/__/auth/handler`
   - the custom domain's handler, if there is a custom domain

## 4. Register the web app

1. Project settings > General > **Add app** > Web.
2. Nickname: `portal`.
3. Do **not** tick "Also set up Firebase Hosting"; the pipeline deploys
   Hosting.
4. Copy `apiKey` and `appId`. They are public by design, not secrets.
5. Google Cloud console > APIs & Services > Credentials > the browser API
   key: confirm that its API restrictions list only Firebase APIs.

## 5. Hosting

1. Build > Hosting > **Get started**. Skip the CLI steps.
2. Hosting > the "…" menu > **Release storage settings**: keep the last 10
   releases.

## 6. Deploy identity for GitHub (no key file)

In the Google Cloud console for the same project:

1. IAM & Admin > Service accounts > **Create**: `github-deploy`.
2. Grant it exactly these roles:
   - Firebase Hosting Admin
   - Firebase Rules Admin
   - Cloud Datastore Index Admin
   - Service Usage Consumer
3. IAM & Admin > Workload Identity Federation > **Create pool**
   `github`, then provider `draftly-research`:
   - Issuer: `https://token.actions.githubusercontent.com`
   - Attribute mapping: `google.subject = assertion.sub`,
     `attribute.repository = assertion.repository`
   - Attribute condition:
     `assertion.repository == 'Draftly-LK/draftly-research'`
4. Service account `github-deploy` > Permissions > **Grant access**:
   - principal
     `principalSet://iam.googleapis.com/<pool resource name>/attribute.repository/Draftly-LK/draftly-research`
   - role **Workload Identity User**
5. Copy the provider's full resource name
   (`projects/<number>/locations/global/workloadIdentityPools/github/providers/draftly-research`)
   and the service account email.

## 7. GitHub environment

In GitHub: repository > Settings > Environments > **New environment**
`staging` (`production` for production).

1. Production only: add required reviewers, and limit deployments to tags
   matching `portal-v*`.
2. Add these environment **variables** (not secrets):

| Variable | Value |
| --- | --- |
| `FIREBASE_PROJECT_ID` | `draftly-qa-portal-staging` |
| `FIREBASE_API_KEY` | from §4 |
| `FIREBASE_APP_ID` | from §4 |
| `FIREBASE_CUSTOM_DOMAIN` | empty unless approved |
| `GCP_WORKLOAD_IDENTITY_PROVIDER` | provider resource name from §6 |
| `GCP_DEPLOY_SERVICE_ACCOUNT` | `github-deploy@draftly-qa-portal-staging.iam.gserviceaccount.com` |

## 8. Operator workstation

1. Give the operator's own Google account the **Firebase Admin** role:
   - staging only at first
   - production per task, removed afterwards
2. On the workstation, run `gcloud auth application-default login`. No
   key file is downloaded.
3. Commands then take
   `--live --project draftly-qa-portal-staging --confirm-project draftly-qa-portal-staging`.

## 9. After setup

Tell the engineer that the steps are done. Then:

1. The first staging deploy runs from GitHub Actions > portal-deploy >
   Run workflow > `staging`.
2. The staging checks run (ADR-012 §14.3 and plan §11), with results in
   `CLOUD_VERIFICATION_REPORT.md`.
3. Production waits for its own approval.
