// Admin SDK access for operator scripts: the emulator, or one live project authorised by the CLI.
import { getApps, initializeApp, type App } from 'firebase-admin/app';
import { getFirestore, type Timestamp, type DocumentReference, type Firestore, type Transaction } from 'firebase-admin/firestore';
import { OperatorError } from './guard.ts';
import { assertTarget } from './guard.ts';

const dbs = new Map<string, Firestore>();

export function adminDb(projectId: string): Firestore {
  // Emulator: never probe the Google Cloud metadata server for credentials. Live: Application
  // Default Credentials from the operator's workstation (gcloud auth application-default login).
  if (assertTarget(projectId) === 'emulator') process.env.METADATA_SERVER_DETECTION ??= "none";
  const existing = dbs.get(projectId);
  if (existing) return existing;
  const name = `ops-${projectId}`;
  const app: App = getApps().find((a) => a.name === name) ?? initializeApp({ projectId }, name);
  const db = getFirestore(app);
  // Read integers as BigInt so ints and doubles stay distinct in backups.
  db.settings({ useBigInt: true });
  dbs.set(projectId, db);
  return db;
}

/** Collections reserved for operator bookkeeping; never backed up or exported. */
export const OPERATOR_COLLECTIONS = new Set(['_restore']);

/** Firestore serves reads at a past time only within the last hour without PITR (Spark). */
export const READ_TIME_WINDOW_MS = 55 * 60 * 1000;

/**
 * Every existing document in the database, depth first, sorted by path.
 *
 * With `readTime`, every document is read as of that one moment, in a read-only transaction
 * (ADR-012 §14.1 layer 1). Collection and document listing cannot use a read time, so discovery
 * uses the current state: a document created after `readTime` is listed but read as missing and
 * left out. A document deleted after `readTime` and before it is listed is missed; the portal does
 * not delete documents in normal use. The run must finish within the one-hour read window.
 */
export async function listAllDocuments(
  db: Firestore,
  opts: { readTime?: Timestamp } = {},
): Promise<Array<{ path: string; data: Record<string, unknown> }>> {
  const out: Array<{ path: string; data: Record<string, unknown> }> = [];
  const read = async (tx: Transaction | null) => {
    const walk = async (refs: DocumentReference[]) => {
      for (let i = 0; i < refs.length; i += 100) {
        const chunk = refs.slice(i, i + 100);
        if (opts.readTime && Date.now() - opts.readTime.toMillis() > READ_TIME_WINDOW_MS) {
          throw new OperatorError('Backup took longer than the one-hour point-in-time read window; run it again.', 'READ_TIME_EXPIRED');
        }
        const snaps = chunk.length ? (tx ? await tx.getAll(...chunk) : await db.getAll(...chunk)) : [];
        for (const snap of snaps) if (snap.exists) out.push({ path: snap.ref.path, data: snap.data() as Record<string, unknown> });
        for (const ref of chunk) for (const sub of await ref.listCollections()) await walk(await sub.listDocuments());
      }
    };
    for (const col of await db.listCollections()) {
      if (OPERATOR_COLLECTIONS.has(col.id)) continue;
      await walk(await col.listDocuments());
    }
  };
  if (opts.readTime) await db.runTransaction((tx) => read(tx), { readOnly: true, readTime: opts.readTime });
  else await read(null);
  return out.sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
}

/**
 * The server's current time as a read time: the readTime of an empty query on the operator
 * collection (one billed read). Using the server clock avoids operator clock skew.
 */
export async function backupReadTime(db: Firestore): Promise<Timestamp> {
  return (await db.collection('_restore').limit(1).get()).readTime;
}
