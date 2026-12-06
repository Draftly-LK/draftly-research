# Backup and restore

## Firestore data

```bash
npm run ops -- keygen  --out <key file>
npm run ops -- backup  --project <id> --key <key file> --out <backup file>
npm run ops -- verify  --key <key file> --in <backup file>
npm run ops -- restore --project <id> --key <key file> --in <backup file>
```

- Backups are encrypted (AES-256-GCM) with a 32-byte team key. The key
  file must be readable by its owner only. Files are never overwritten and
  never written inside a Git work tree.
- Run `verify` straight after every backup.
- Restore writes only into an empty database. An interrupted restore can
  be run again and resumes. A second restore is refused while one is in
  progress.
- A backup is refused before any write if it is corrupt, truncated,
  tampered with, encrypted with another key, from another project, from an
  incompatible version, or has broken relationships (for example a review
  without its assignment, or a pseudonym whose registry entry names another
  account).

These behaviours are tested against the emulator (T13, and T20 for relink
state). They have not been tried on a real Firebase project.

## Auth accounts and Firestore records together

Firestore documents are keyed by the Firebase Auth account ID (UID). A
restore is only useful if the same UIDs exist in Auth. The plan for a real
project:

1. Export Auth accounts with `firebase auth:export` at the same time as
   the Firestore backup, encrypt the export the same way, and store the
   two together.
2. To recover, import Auth with `firebase auth:import` first, then restore
   Firestore.
3. Check that a test account signs in with Google and maps to the same UID.

Steps 1 to 3 are unverified: they are on the Phase 10 cloud checklist.
Until then, the scripts refuse to restore into a different project.

## Open decision

The production backup key custodian, the second sealed copy, the schedule
and the retention period are not decided (ARCHITECTURE.md §14.1, R13).
They must be decided before any real data exists.
