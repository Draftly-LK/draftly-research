// Shared POC-A test harness: emulator environment, synthetic fixtures and
// client-side helpers that mirror how the portal will write documents.
// All data here is synthetic. No reviewer data is used.
import { readFileSync } from 'node:fs';
import { toStored as contractToStored, type ReviewFields } from '@draftly-portal/contract';
import { fileURLToPath } from 'node:url';
import {
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import {
  doc,
  serverTimestamp,
  setDoc,
  setLogLevel,
  Timestamp,
  writeBatch,
  type DocumentData,
  type Firestore,
} from 'firebase/firestore';

// Denied requests are expected in these tests; keep the SDK from logging each one.
setLogLevel('silent');

export const PROJECT_ID = 'demo-draftly-portal';
export const DS = 'demo-ds-1';
export const DS2 = 'demo-ds-2';
export const IRAC = ['issue', 'rule', 'application', 'conclusion'] as const;

const RULES_PATH = fileURLToPath(new URL('../../firestore.rules', import.meta.url));

export async function startEnv(): Promise<RulesTestEnvironment> {
  return initializeTestEnvironment({
    projectId: PROJECT_ID,
    firestore: {
      rules: readFileSync(RULES_PATH, 'utf8'),
      host: '127.0.0.1',
      port: 8080,
    },
  });
}

// ---------- actors ----------

export const USERS = {
  a: { uid: 'rev-a', email: 'a@example.test', status: 'active' },
  b: { uid: 'rev-b', email: 'b@example.test', status: 'active' },
  pending: { uid: 'rev-pending', email: 'p@example.test', status: 'pending' },
  suspended: { uid: 'rev-suspended', email: 's@example.test', status: 'suspended' },
  admin: { uid: 'adm-1', email: 'adm@example.test', status: 'active', admin: true },
  suspendedAdmin: { uid: 'adm-2', email: 'adm2@example.test', status: 'suspended', admin: true },
  // ADR-006 option B: the claim alone (stale token after revocation) or the field alone is not enough.
  staleAdmin: { uid: 'adm-stale', email: 'adm3@example.test', status: 'active', admin: true, adminRole: false },
  roleOnly: { uid: 'adm-role-only', email: 'adm4@example.test', status: 'active', admin: false, adminRole: true },
} as const;

export type Actor = keyof typeof USERS;

/** The operator-set `adminRole` field: defaults to the claim unless the fixture says otherwise. */
export function adminRoleOf(u: (typeof USERS)[Actor]): boolean {
  if ('adminRole' in u) return u.adminRole;
  return 'admin' in u && u.admin;
}

/** The fixture pseudonym of a fixture account. */
export function reviewerIdOf(uid: string): string {
  return uid.toUpperCase().replace(/[^A-Z0-9-]/g, '-').slice(0, 16);
}

export function dbAs(env: RulesTestEnvironment, who: Actor | 'anon' | 'unregistered'): Firestore {
  if (who === 'anon') return env.unauthenticatedContext().firestore() as unknown as Firestore;
  if (who === 'unregistered') {
    return env.authenticatedContext('rev-new', { email: 'new@example.test' }).firestore() as unknown as Firestore;
  }
  const u = USERS[who];
  const claims: Record<string, unknown> = { email: u.email };
  if ('admin' in u && u.admin) claims.admin = true;
  return env.authenticatedContext(u.uid, claims).firestore() as unknown as Firestore;
}

// ---------- synthetic research data ----------

export function citationIds(qid: string, n: number): string[] {
  return Array.from({ length: n }, (_, i) => `PROV-${qid}-${String(i + 1).padStart(3, '0')}`);
}

export function aidOf(qid: string, uid: string, ds = DS): string {
  return `${ds}__${qid}__${uid}`;
}

export interface Seed {
  questions: Array<{ qid: string; n: number; ds?: string }>;
  assignments: Array<{ qid: string; uid: string; ds?: string; active?: boolean }>;
}

export async function seed(env: RulesTestEnvironment, s: Seed): Promise<void> {
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore() as unknown as Firestore;
    const now = Timestamp.now();
    let batch = writeBatch(db);
    let ops = 0;
    const put = async (path: string, data: DocumentData) => {
      batch.set(doc(db, path), data);
      if (++ops % 400 === 0) {
        await batch.commit();
        batch = writeBatch(db);
      }
    };
    for (const u of Object.values(USERS)) {
      const reviewerId = reviewerIdOf(u.uid);
      await put(`users/${u.uid}`, {
        email: u.email,
        status: u.status,
        statusRevision: 1,
        createdAt: now,
        reviewerId,
        ...(adminRoleOf(u) ? { adminRole: true } : {}),
      });
      // Phase 08: every pseudonym in use is claimed in the registry.
      await put(`reviewerIds/${reviewerId}`, { uid: u.uid });
    }
    for (const ds of [DS, DS2]) {
      await put(`datasets/${ds}`, {
        state: 'active',
        guidelineVersion: ds === DS ? '1' : '2',
        corpusFingerprint: `synthetic-fingerprint-${ds}`,
        draftVersion: `synthetic-draft-${ds}`,
      });
    }
    for (const [order, q] of s.questions.entries()) {
      const ds = q.ds ?? DS;
      await put(`datasets/${ds}/questions/${q.qid}`, {
        id: q.qid,
        order,
        matter: `TM${q.qid.slice(2, 5)}`,
        question: `Synthetic question ${q.qid}`,
        citationIds: citationIds(q.qid, q.n),
      });
      await put(`datasets/${ds}/agentNotes/${q.qid}`, {
        blocker: 'synthetic blocker',
        citations: {},
      });
    }
    for (const a of s.assignments) {
      const ds = a.ds ?? DS;
      const q = s.questions.find((x) => x.qid === a.qid && (x.ds ?? DS) === ds);
      if (!q) throw new Error(`seed: no question ${a.qid}`);
      await put(`assignments/${aidOf(a.qid, a.uid, ds)}`, {
        uid: a.uid,
        datasetVersion: ds,
        questionId: a.qid,
        guidelineVersion: ds === DS ? '1' : '2',
        citationIds: citationIds(a.qid, q.n),
        active: a.active ?? true,
        assignedBy: USERS.admin.uid,
        assignedAt: now,
      });
    }
    await batch.commit();
  });
}

// ---------- review contract (single source: @draftly-portal/contract) ----------

export type { ReviewFields as LegacyReview } from '@draftly-portal/contract';
export { blankFields as blankLegacy, isBlank as jsBlank } from '@draftly-portal/contract';

// Client representation stored in Firestore (DATABASE_DESIGN.md 3.6), from the shared contract.
export function toStored(r: ReviewFields): DocumentData {
  return contractToStored(r) as unknown as DocumentData;
}

// ---------- client write helpers ----------

export interface ReviewMeta {
  uid: string;
  qid: string;
  ds?: string;
  guidelineVersion?: string;
}

export function reviewDoc(meta: ReviewMeta, body: DocumentData, extra: DocumentData = {}): DocumentData {
  return {
    uid: meta.uid,
    datasetVersion: meta.ds ?? DS,
    questionId: meta.qid,
    guidelineVersion: meta.guidelineVersion ?? ((meta.ds ?? DS) === DS ? '1' : '2'),
    state: 'draft',
    revision: 1,
    ...toStored({ verdict: '', statutesOnly: '', note: '', labels: {}, suggestions: {}, missing: [] }),
    ...body,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    submittedAt: null,
    ...extra,
  };
}

export async function createDraft(db: Firestore, meta: ReviewMeta, body: DocumentData = {}): Promise<void> {
  await setDoc(doc(db, 'reviews', aidOf(meta.qid, meta.uid, meta.ds)), reviewDoc(meta, body));
}

// Update a draft with an optimistic revision; fields replace the stored values.
export async function saveDraft(db: Firestore, meta: ReviewMeta, revision: number, body: DocumentData): Promise<void> {
  const batch = writeBatch(db);
  batch.update(doc(db, 'reviews', aidOf(meta.qid, meta.uid, meta.ds)), {
    ...body,
    revision,
    updatedAt: serverTimestamp(),
  });
  await batch.commit();
}

// Submit = review write + audit event in one atomic batch.
export async function submit(
  db: Firestore,
  meta: ReviewMeta,
  body: DocumentData,
  opts: { mode?: 'create' | 'update'; revision?: number; withAudit?: boolean; auditOverrides?: DocumentData } = {},
): Promise<void> {
  const aid = aidOf(meta.qid, meta.uid, meta.ds);
  const batch = writeBatch(db);
  const ref = doc(db, 'reviews', aid);
  if ((opts.mode ?? 'create') === 'create') {
    batch.set(ref, reviewDoc(meta, body, { state: 'submitted', submittedAt: serverTimestamp() }));
  } else {
    batch.update(ref, {
      ...body,
      state: 'submitted',
      revision: opts.revision ?? 2,
      updatedAt: serverTimestamp(),
      submittedAt: serverTimestamp(),
    });
  }
  if (opts.withAudit ?? true) {
    batch.set(doc(db, 'audit', `submit__${aid}`), {
      actor: meta.uid,
      action: 'submit',
      target: aid,
      at: serverTimestamp(),
      ...opts.auditOverrides,
    });
  }
  await batch.commit();
}

// A legacy-valid approval for n citations.
export function approveAll(qid: string, n: number): ReviewFields {
  const labels = Object.fromEntries(citationIds(qid, n).map((c) => [c, 'Essential']));
  return { verdict: 'Approve', statutesOnly: 'Yes', note: '', labels, suggestions: {}, missing: [] };
}
