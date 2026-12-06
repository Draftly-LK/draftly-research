# Operator guide

The operator runs `draftly-portal-ops` (in `qa/portal`, `npm run ops --`).
Every command uses the Firebase Admin SDK, which bypasses the security
rules. By default the commands run only against the emulators with a
`demo-` project. A live project needs `--live --confirm-project <id>`, the
ID must be an alias in `qa/portal/.firebaserc`, no emulator variable may be
set, and credentials come from Application Default Credentials
(`gcloud auth application-default login`). `demo-seed` never runs live.

```bash
export FIRESTORE_EMULATOR_HOST=127.0.0.1:8080
export FIREBASE_AUTH_EMULATOR_HOST=127.0.0.1:9099
npm run ops -- <command> --project demo-draftly-portal ...
```

## Commands

| Command | Use |
| --- | --- |
| `dataset prepare --out <dir>` | Build the dataset artifact from the research pipeline output. |
| `dataset import --project <id> --in <dir>` | Import a dataset version. A different artifact under an existing version is refused. |
| `dataset verify --project <id> --in <dir>` | Compare the database with the artifact, hash by hash. |
| `admin grant\|revoke --project <id> --email <email>` | Give or remove admin rights. Revoke removes `adminRole` first, so rights end at once. |
| `relink --project <id> --from-email <old> --to-email <new>` | Move a reviewer to a new Google account. |
| `export --project <id> --dataset <version> --out <dir> [--include-drafts]` | Research export (JSON and CSV, pseudonyms only). Drafts only on explicit request. |
| `keygen`, `backup`, `verify`, `restore` | See [Backup and restore](backup-and-restore.md). |
| `demo-seed --project <id>` | Synthetic demo accounts and data. Emulator only. |

Exports, keys and backups are refused inside a Git work tree. Keep them in
team-controlled storage outside the repository.

## Relinking a reviewer who lost their Google account

1. An admin suspends the old account in the portal.
2. The reviewer signs in once with the new Google account. It appears as
   pending.
3. Run `relink --from-email <old> --to-email <new>`.
4. An admin approves the new account. It keeps the same pseudonym, so no
   new pseudonym is asked for.

What relink does:

- Moves the pseudonym's registry entry to the new account and marks the
  old account as replaced, in one transaction, with a `relink` audit event.
- Moves each open assignment and its draft to the new account, writing an
  `assign` and a `revoke` audit event for each.
- Leaves submitted reviews under the old account, unchanged. Exports group
  by pseudonym, so the work stays together.

It refuses, changing nothing, when the old account is not suspended, the
new account is not pending or already has a pseudonym, either account is
an admin, or the registry names someone else. If it stops part way, run the
same command again: finished steps are not repeated.
