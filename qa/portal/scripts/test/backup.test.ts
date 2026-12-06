// T13 encrypted backup and verified restore (emulator, synthetic data).
import { execFileSync } from 'node:child_process';
import { chmodSync, mkdtempSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { assertFails, assertSucceeds, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import {
  Bytes,
  deleteDoc,
  doc,
  GeoPoint,
  getDoc,
  serverTimestamp,
  setDoc,
  Timestamp as ClientTimestamp,
  updateDoc,
  writeBatch,
  type Firestore,
} from 'firebase/firestore';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { aidOf, approveAll, createDraft, DS, dbAs, PROJECT_ID, saveDraft, seed, startEnv, submit, toStored, USERS } from '../../firebase/tests/support/env.ts';
import { buildPayload, createBackup, readBackup, restoreBackup, snapshotDocuments, type BackupPayload } from '../src/backup.ts';
import { generateKeyFile, loadKey, seal } from '../src/lib/crypto.ts';
import { adminDb, listAllDocuments } from '../src/lib/firestore.ts';
import { Timestamp } from 'firebase-admin/firestore';
import { OperatorError } from '../src/lib/guard.ts';
import { relationshipProblems } from '../src/lib/relationships.ts';
import { canonicalJson, docHash } from '../src/lib/serialize.ts';

let env: RulesTestEnvironment;
let dir: string;
let keyFile: string;
let backupFile: string;
let before: Map<string, string>;
const CANARY = 'CANARY-PRIVATE-NOTE-7f3a';
const Q1 = 'TB001-Q01';
const Q2 = 'TB002-Q01';
const Q3 = 'TB003-Q01';

const hashes = async () => new Map((await snapshotDocuments(adminDb(PROJECT_ID))).map((d) => [d.path, d.sha256]));
const docCount = async () => (await listAllDocuments(adminDb(PROJECT_ID))).length;
const fresh = (name: string) => join(dir, `${name}-${Math.random().toString(36).slice(2)}.dbk`);
const resealed = (mutate: (p: BackupPayload) => void): string => {
  const p = readBackup(backupFile, keyFile);
  mutate(p);
  const f = fresh('forged');
  writeFileSync(f, seal(canonicalJson(p), loadKey(keyFile)), { mode: 0o600 });
  return f;
};
const restore = (inFile: string, extra: Partial<Parameters<typeof restoreBackup>[0]> = {}) =>
  restoreBackup({ projectId: PROJECT_ID, keyFile, inFile, ...extra });

async function seedRealistic() {
  await env.clearFirestore();
  await seed(env, {
    questions: [{ qid: Q1, n: 3 }, { qid: Q2, n: 28 }, { qid: Q3, n: 0 }],
    assignments: [{ qid: Q1, uid: USERS.a.uid }, { qid: Q2, uid: USERS.a.uid }, { qid: Q1, uid: USERS.b.uid }, { qid: Q3, uid: USERS.b.uid }],
  });
  const a = dbAs(env, 'a');
  await submit(a, { uid: USERS.a.uid, qid: Q1 }, toStored({ ...approveAll(Q1, 3), note: CANARY }));
  await createDraft(a, { uid: USERS.a.uid, qid: Q2 }, toStored({ verdict: 'Unsure', statutesOnly: '', note: 'draft', labels: {}, suggestions: { issue: '  ' }, missing: [{ id: 'm1', citation: '', reason: '' }] }));
  await createDraft(dbAs(env, 'b'), { uid: USERS.b.uid, qid: Q1 });
  const admin = dbAs(env, 'admin');
  const approve = writeBatch(admin);
  approve.update(doc(admin, `users/${USERS.pending.uid}`), { status: 'active', statusRevision: 2 });
  approve.set(doc(admin, `audit/user__${USERS.pending.uid}__2`), { actor: USERS.admin.uid, action: 'user', target: USERS.pending.uid, at: serverTimestamp() });
  await approve.commit();
  const revoke = writeBatch(admin);
  revoke.update(doc(admin, `assignments/${aidOf(Q3, USERS.b.uid)}`), { active: false });
  revoke.set(doc(admin, `audit/revoke__${aidOf(Q3, USERS.b.uid)}`), { actor: USERS.admin.uid, action: 'revoke', target: aidOf(Q3, USERS.b.uid), at: serverTimestamp() });
  await revoke.commit();
  // Every Firestore value type, to check type fidelity through backup and restore.
  await env.withSecurityRulesDisabled(async (c) => {
    const db = c.firestore() as unknown as Firestore;
    await setDoc(doc(db, 'typeprobe/all'), {
      int: 7, neg: -42, dbl: 1.5, tiny: 1e-9, bool: false, nul: null, str: 'සිංහල 😀',
      ts: new ClientTimestamp(1_796_338_546, 709_123_000),
      arr: [1, 'a', { x: [true, null] }], map: { nested: { deep: 'v' }, $ts: 'tricky key' },
      bytes: Bytes.fromUint8Array(new Uint8Array([0, 1, 254, 255])), geo: new GeoPoint(6.9271, 79.8612),
      ref: doc(db, `users/${USERS.a.uid}`),
    });
  });
}

beforeAll(async () => {
  env = await startEnv();
  dir = mkdtempSync(join(tmpdir(), 'draftly-backup-test-'));
  keyFile = join(dir, 'team.key');
  generateKeyFile(keyFile);
  await seedRealistic();
  before = await hashes();
  backupFile = join(dir, 'backup.dbk');
  await createBackup({ projectId: PROJECT_ID, keyFile, outFile: backupFile });
}, 300_000);
afterAll(async () => {
  await env.cleanup();
});

describe('[T13] backup creation', () => {
  it('[T13][NFR-10][NFR-03] the backup is encrypted, private to the owner and covers every document', () => {
    const bytes = readFileSync(backupFile);
    expect(statSync(backupFile).mode & 0o777).toBe(0o600);
    expect(statSync(keyFile).mode & 0o777).toBe(0o600);
    expect(bytes.includes(Buffer.from(CANARY))).toBe(false);
    expect(bytes.includes(Buffer.from('a@example.test'))).toBe(false);
    const p = readBackup(backupFile, keyFile);
    expect(p.manifest.total).toBe(before.size);
    expect(new Set(p.documents.map((d) => d.path))).toEqual(new Set(before.keys()));
    expect(p.manifest.relationshipProblems).toEqual([]);
    expect(p.manifest.counts).toMatchObject({ users: Object.keys(USERS).length, datasets: 2, audit: 3, reviews: 3, assignments: 4, 'datasets/questions': 3, 'datasets/agentNotes': 3, typeprobe: 1 });
  });
});

describe('[T13] point-in-time backup reads (ADR-012 §14.1)', () => {
  it('[T13][NFR-10] every document is read as of one readTime: later edits and new documents are not seen', async () => {
    const db = adminDb(PROJECT_ID);
    await db.doc('pitprobe/a').set({ v: 1 });
    await new Promise((r) => setTimeout(r, 1_100));
    const readTime = Timestamp.now();
    await new Promise((r) => setTimeout(r, 1_100));
    await db.doc('pitprobe/a').set({ v: 2 });
    await db.doc('pitprobe/b').set({ v: 9 });
    try {
      const docs = await listAllDocuments(db, { readTime });
      const probe = docs.filter((d) => d.path.startsWith('pitprobe/'));
      expect(probe).toEqual([{ path: 'pitprobe/a', data: { v: 1n } }]);
      const now = (await listAllDocuments(db)).filter((d) => d.path.startsWith('pitprobe/'));
      expect(now.map((d) => d.path)).toEqual(['pitprobe/a', 'pitprobe/b']);
    } finally {
      await db.recursiveDelete(db.collection('pitprobe'));
    }
  });

  it('[T13][NFR-10] the manifest records the read time', () => {
    const m = readBackup(backupFile, keyFile).manifest;
    expect(Date.parse(m.readTime ?? '')).toBeLessThanOrEqual(Date.parse(m.createdAt));
  });
});

describe('[T13] verified restore', () => {
  beforeEach(async () => {
    await env.clearFirestore();
  });

  it('[T13][NFR-10][FR-045] restore into an empty database reproduces every document exactly (counts, hashes, types)', async () => {
    const report = await restore(backupFile);
    expect(report.verified).toBe(true);
    expect(report.documents).toBe(before.size);
    expect(await hashes()).toEqual(before); // independent of restore's own verification
    const { documents } = await (async () => ({ documents: await snapshotDocuments(adminDb(PROJECT_ID)) }))();
    expect(relationshipProblems(new Map(documents.map((d) => [d.path, d.data])))).toEqual([]);
  });

  it('[T13][FR-035][FR-010][FR-025] after restore: isolation, immutability, blinding and int types still hold under the rules', async () => {
    await restore(backupFile);
    const a = dbAs(env, 'a');
    const b = dbAs(env, 'b');
    const submitted = doc(a, `reviews/${aidOf(Q1, USERS.a.uid)}`);
    await assertSucceeds(getDoc(submitted));
    expect((await getDoc(submitted)).get('note')).toBe(CANARY);
    await assertFails(updateDoc(submitted, { note: 'edit after restore', revision: 2, updatedAt: serverTimestamp() }));
    await assertFails(deleteDoc(submitted));
    await assertFails(getDoc(doc(b, `reviews/${aidOf(Q1, USERS.a.uid)}`)));
    await assertFails(getDoc(doc(a, `datasets/${DS}/agentNotes/${Q1}`)));
    // revision restored as an integer: the rules accept the next optimistic revision
    await assertSucceeds(saveDraft(a, { uid: USERS.a.uid, qid: Q2 }, 2, { note: 'continued after restore' }));
    // the approved user is active; the revoked assignment stays revoked
    await assertSucceeds(getDoc(doc(dbAs(env, 'pending'), `datasets/${DS}`)));
    await assertFails(createDraft(b, { uid: USERS.b.uid, qid: Q3 }));
  });

  it('[T13][NFR-10] restore refuses a database that already holds data, and changes nothing', async () => {
    await restore(backupFile);
    const snapshot = await hashes();
    await expect(restore(backupFile)).rejects.toMatchObject({ code: 'TARGET_NOT_EMPTY' });
    expect(await hashes()).toEqual(snapshot);
  });

  it('[T13][NFR-10] an interrupted restore resumes to a verified, identical state; another backup cannot start meanwhile', async () => {
    await expect(restore(backupFile, { batchSize: 5, failAfterBatches: 2 })).rejects.toMatchObject({ code: 'INTERRUPTED' });
    const partial = await docCount();
    expect(partial).toBe(10);
    const other = resealed((p) => { p.manifest.backupId = 'another-backup'; });
    await expect(restore(other)).rejects.toMatchObject({ code: 'RESTORE_IN_PROGRESS' });
    const report = await restore(backupFile, { batchSize: 5 });
    expect(report.resumed).toBe(true);
    expect(await hashes()).toEqual(before);
  });

  it('[T13][NFR-10] restore markers are invisible to clients and excluded from later backups', async () => {
    await restore(backupFile);
    const p = readBackup(backupFile, keyFile);
    for (const who of ['a', 'admin'] as const) {
      await assertFails(getDoc(doc(dbAs(env, who), `_restore/${p.manifest.backupId}`)));
      await assertFails(setDoc(doc(dbAs(env, who), '_restore/x'), { state: 'complete' }));
    }
    const again = fresh('second');
    const m = await createBackup({ projectId: PROJECT_ID, keyFile, outFile: again });
    expect(Object.keys(m.counts).some((k) => k.startsWith('_restore'))).toBe(false);
    expect(m.setSha256).toBe(p.manifest.setSha256);
  });
});

describe('[T13] damaged, forged and incompatible backups are rejected before any write', () => {
  beforeEach(async () => {
    await env.clearFirestore();
  });
  const rejects = async (file: string, code: string) => {
    await expect(restore(file)).rejects.toMatchObject({ code });
    expect(await docCount()).toBe(0);
  };

  it('[T13] corrupted ciphertext (one flipped byte)', async () => {
    const bytes = readFileSync(backupFile);
    bytes[Math.floor(bytes.length / 2)] = (bytes[Math.floor(bytes.length / 2)] as number) ^ 0x01;
    const f = fresh('flipped');
    writeFileSync(f, bytes, { mode: 0o600 });
    await rejects(f, 'CORRUPTED');
  });

  it('[T13] truncated file (incomplete copy)', async () => {
    const bytes = readFileSync(backupFile);
    for (const len of [bytes.length - 1, Math.floor(bytes.length / 2), 30]) {
      const f = fresh('truncated');
      writeFileSync(f, bytes.subarray(0, len), { mode: 0o600 });
      await expect(restore(f)).rejects.toBeInstanceOf(OperatorError);
    }
    expect(await docCount()).toBe(0);
  });

  it('[T13] modified header (bound as authenticated data)', async () => {
    const text = readFileSync(backupFile);
    const i = text.indexOf(Buffer.from('"iv":"')) + 6;
    text[i] = text[i] === 0x41 ? 0x42 : 0x41;
    const f = fresh('header');
    writeFileSync(f, text, { mode: 0o600 });
    await rejects(f, 'CORRUPTED');
  });

  it('[T13][NFR-02] wrong key', async () => {
    const other = join(dir, `other-${Math.random().toString(36).slice(2)}.key`);
    generateKeyFile(other);
    await expect(restoreBackup({ projectId: PROJECT_ID, keyFile: other, inFile: backupFile })).rejects.toMatchObject({ code: 'WRONG_KEY' });
  });

  it('[T13] incomplete backup: a document removed (manifest unchanged)', async () => {
    await rejects(resealed((p) => { p.documents.pop(); }), 'INCOMPLETE');
  });

  it('[T13] duplicate records', async () => {
    await rejects(resealed((p) => { p.documents.push(p.documents[0] as BackupPayload['documents'][number]); p.manifest.total++; }), 'DUPLICATE');
  });

  it('[T13] tampered document content (hash no longer matches)', async () => {
    await rejects(resealed((p) => {
      const d = p.documents.find((x) => x.path.startsWith('reviews/'));
      if (d) d.data = { $map: { note: 'tampered' } };
    }), 'INTEGRITY');
  });

  it('[T13] tampered document with a recomputed hash (manifest set hash no longer matches)', async () => {
    await rejects(resealed((p) => {
      const d = p.documents.find((x) => x.path.startsWith('reviews/'));
      if (d) { d.data = { $map: { note: 'tampered' } }; d.sha256 = docHash(d.path, d.data); }
    }), 'INTEGRITY');
  });

  it('[T13] incompatible versions: file format, payload format and data model', async () => {
    await rejects(resealed((p) => { p.manifest.formatVersion = 2; }), 'INCOMPATIBLE_VERSION');
    await rejects(resealed((p) => { p.manifest.dataModel = 'portal-data-9'; }), 'INCOMPATIBLE_VERSION');
    const raw = readFileSync(backupFile, 'latin1').replace('{"v":1,', '{"v":2,');
    const f = fresh('v2');
    writeFileSync(f, Buffer.from(raw, 'latin1'), { mode: 0o600 });
    await rejects(f, 'INCOMPATIBLE_VERSION');
  });

  it('[T13] broken relationships (a review whose assignment is missing) are refused', async () => {
    const p = readBackup(backupFile, keyFile);
    const docs = p.documents.filter((d) => d.path !== `assignments/${aidOf(Q1, USERS.a.uid)}`);
    const forged = buildPayload(PROJECT_ID, docs);
    const f = fresh('relationships');
    writeFileSync(f, seal(canonicalJson(forged), loadKey(keyFile)), { mode: 0o600 });
    await rejects(f, 'RELATIONSHIPS');
  });

  it('[T13] a backup from another project is refused (Auth UIDs would not match)', async () => {
    await rejects(resealed((p) => { p.manifest.projectId = 'demo-other-project'; }), 'PROJECT_MISMATCH');
  });
});

describe('[T13] operator guards: unauthorized or unsafe operations', () => {
  it('[T13][NFR-01][NFR-02] scripts refuse to run without the emulator or against a non-demo project', async () => {
    const saved = process.env.FIRESTORE_EMULATOR_HOST;
    delete process.env.FIRESTORE_EMULATOR_HOST;
    try {
      expect(() => adminDb('demo-unconfigured')).toThrow(expect.objectContaining({ code: 'NOT_EMULATOR' }));
    } finally {
      process.env.FIRESTORE_EMULATOR_HOST = saved;
    }
    expect(() => adminDb('draftly-production')).toThrow(expect.objectContaining({ code: 'NOT_DEMO_PROJECT' }));
    await expect(createBackup({ projectId: 'draftly-production', keyFile, outFile: fresh('prod') })).rejects.toMatchObject({ code: 'NOT_DEMO_PROJECT' });
  });

  it('[T13][NFR-02] backups and keys cannot be written inside the Git work tree', async () => {
    const inRepo = resolve(process.cwd(), 'backups', 'b.dbk');
    await expect(createBackup({ projectId: PROJECT_ID, keyFile, outFile: inRepo })).rejects.toMatchObject({ code: 'INSIDE_GIT' });
    expect(() => generateKeyFile(resolve(process.cwd(), 'team.key'))).toThrow(expect.objectContaining({ code: 'INSIDE_GIT' }));
  });

  it('[T13][NFR-02] a key file readable by other users is refused; existing files are never overwritten', async () => {
    const loose = join(dir, `loose-${Math.random().toString(36).slice(2)}.key`);
    generateKeyFile(loose);
    chmodSync(loose, 0o644);
    expect(() => loadKey(loose)).toThrow(expect.objectContaining({ code: 'KEY_PERMISSIONS' }));
    expect(() => generateKeyFile(keyFile)).toThrow(expect.objectContaining({ code: 'EXISTS' }));
    await expect(createBackup({ projectId: PROJECT_ID, keyFile, outFile: backupFile })).rejects.toMatchObject({ code: 'EXISTS' });
  });

  it('[T13][NFR-02] Git ignores credential, backup, key and export file patterns inside qa/portal', () => {
    const repo = resolve(process.cwd(), '..', '..');
    const paths = [
      'qa/portal/team.key', 'qa/portal/x.dbk', 'qa/portal/backups/a.json', 'qa/portal/exports/a.csv',
      'qa/portal/draftly-review-R01.csv', 'qa/portal/draftly-review-R01.json', 'qa/portal/draftly-export-v2-x.json',
      'qa/portal/sa-service-account.json', 'qa/portal/scripts/.env.local', 'qa/portal/creds.key.json', 'qa/portal/reports/raw/x.json',
    ];
    for (const p of paths) {
      expect(() => execFileSync('git', ['check-ignore', '-q', p], { cwd: repo }), p).not.toThrow();
    }
  });

  it('[T13][NFR-10] the CLI runs on Node type stripping: keygen, backup and verify', async () => {
    await env.clearFirestore();
    await restore(backupFile); // known content for the CLI to back up
    const k = join(dir, `cli-${Math.random().toString(36).slice(2)}.key`);
    const f = fresh('cli');
    const run = (...args: string[]) => execFileSync(process.execPath, ['scripts/src/cli.ts', ...args], { cwd: process.cwd(), env: process.env, encoding: 'utf8' });
    expect(run('keygen', '--out', k)).toContain('Key written');
    expect(JSON.parse(run('backup', '--project', PROJECT_ID, '--key', k, '--out', f)).format).toBe('draftly-portal-backup');
    expect(JSON.parse(run('verify', '--key', k, '--in', f)).total).toBe(before.size);
    expect(() => run('backup', '--project', 'draftly-production', '--key', k, '--out', fresh('cli2'))).toThrow();
  });
});
