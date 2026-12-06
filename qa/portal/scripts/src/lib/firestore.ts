// Admin SDK access for operator scripts (emulator only in POC-B).
import { getApps, initializeApp, type App } from 'firebase-admin/app';
import { getFirestore, type DocumentReference, type Firestore } from 'firebase-admin/firestore';
import { assertEmulatorTarget } from './guard.ts';

const dbs = new Map<string, Firestore>();

export function adminDb(projectId: string): Firestore {
  assertEmulatorTarget(projectId);
  // Emulator only: never probe the Google Cloud metadata server for credentials.
  process.env.METADATA_SERVER_DETECTION ??= "none";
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

/** Every existing document in the database, depth first, sorted by path. */
export async function listAllDocuments(db: Firestore): Promise<Array<{ path: string; data: Record<string, unknown> }>> {
  const out: Array<{ path: string; data: Record<string, unknown> }> = [];
  const walk = async (refs: DocumentReference[]) => {
    for (const ref of refs) {
      const snap = await ref.get();
      if (snap.exists) out.push({ path: ref.path, data: snap.data() as Record<string, unknown> });
      for (const sub of await ref.listCollections()) await walk(await sub.listDocuments());
    }
  };
  for (const col of await db.listCollections()) {
    if (OPERATOR_COLLECTIONS.has(col.id)) continue;
    await walk(await col.listDocuments());
  }
  return out.sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
}
