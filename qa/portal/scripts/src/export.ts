// Research export (FR-042, FR-043): legacy-compatible v1 JSON and CSV per
// reviewer, a lossless canonical v2 JSON, and a manifest with checksums.
import { existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Timestamp } from 'firebase-admin/firestore';
import {
  exportV1,
  exportV2,
  legacyFileName,
  STORED_BODY_KEYS,
  toCsv,
  toJson,
  type DatasetMeta,
  type ExportSource,
  type StoredReviewBody,
} from '@draftly-portal/contract';
import { adminDb } from './lib/firestore.ts';
import { assertOutsideGit, OperatorError } from './lib/guard.ts';
import { sha256 } from './lib/serialize.ts';

export interface ExportOptions {
  projectId: string;
  datasetVersion: string;
  outDir: string;
  includeDrafts?: boolean;
}

export interface ExportManifest {
  exportManifestVersion: 1;
  datasetVersion: string;
  corpusFingerprint: string;
  draftVersion: string;
  guidelineVersion: string;
  exportedAt: string;
  filters: { includeDrafts: boolean };
  ordering: string;
  counts: { reviewers: number; reviews: number; submitted: number; drafts: number };
  files: Array<{ name: string; bytes: number; sha256: string }>;
}

const num = (v: unknown): number => (typeof v === 'bigint' ? Number(v) : (v as number));

export async function loadExportSources(projectId: string, datasetVersion: string) {
  const db = adminDb(projectId);
  const ds = await db.doc(`datasets/${datasetVersion}`).get();
  if (!ds.exists) throw new OperatorError(`Dataset ${datasetVersion} not found.`, 'NOT_FOUND');
  const dataset: DatasetMeta = {
    datasetVersion,
    corpusFingerprint: ds.get('corpusFingerprint') as string,
    draftVersion: ds.get('draftVersion') as string,
    guidelineVersion: ds.get('guidelineVersion') as string,
  };
  const questions = new Map<string, { matter: string; order: number; citationIds: string[] }>();
  for (const q of (await db.collection(`datasets/${datasetVersion}/questions`).get()).docs) {
    questions.set(q.id, { matter: q.get('matter') as string, order: num(q.get('order')), citationIds: q.get('citationIds') as string[] });
  }
  const pseudonyms = new Map<string, string>();
  for (const u of (await db.collection('users').get()).docs) {
    const rid = u.get('reviewerId');
    if (typeof rid === 'string') pseudonyms.set(u.id, rid);
  }
  const byReviewer = new Map<string, ExportSource[]>();
  for (const r of (await db.collection('reviews').where('datasetVersion', '==', datasetVersion).get()).docs) {
    const d = r.data();
    const q = questions.get(d.questionId as string);
    if (!q) throw new OperatorError(`Review ${r.id} refers to a missing question.`, 'RELATIONSHIPS');
    const reviewerId = pseudonyms.get(d.uid as string);
    if (!reviewerId) throw new OperatorError(`Review ${r.id} belongs to an account without a pseudonymous reviewer ID; refusing to export identities.`, 'NO_PSEUDONYM');
    const stored = Object.fromEntries(STORED_BODY_KEYS.map((k) => [k, d[k]])) as unknown as StoredReviewBody;
    const source: ExportSource = {
      questionId: d.questionId as string,
      matterId: q.matter,
      order: q.order,
      citationIds: q.citationIds,
      state: d.state as 'draft' | 'submitted',
      revision: num(d.revision),
      stored,
      updatedAt: (d.updatedAt as Timestamp | null) ?? null,
      submittedAt: (d.submittedAt as Timestamp | null) ?? null,
    };
    byReviewer.set(reviewerId, [...(byReviewer.get(reviewerId) ?? []), source]);
  }
  return { dataset, byReviewer: new Map([...byReviewer].sort(([a], [b]) => (a < b ? -1 : 1))) };
}

export async function exportResearch(o: ExportOptions): Promise<ExportManifest> {
  assertOutsideGit(o.outDir, 'an export directory');
  if (existsSync(o.outDir) && readdirSync(o.outDir).length) throw new OperatorError(`Refusing to write into non-empty ${o.outDir}`, 'EXISTS');
  const includeDrafts = o.includeDrafts ?? false;
  const { dataset, byReviewer } = await loadExportSources(o.projectId, o.datasetVersion);
  mkdirSync(o.outDir, { recursive: true, mode: 0o700 });

  const files: ExportManifest['files'] = [];
  const write = (name: string, text: string) => {
    writeFileSync(join(o.outDir, name), text, { mode: 0o600, flag: 'wx' });
    files.push({ name, bytes: Buffer.byteLength(text, 'utf8'), sha256: sha256(text) });
  };
  let reviews = 0;
  let submitted = 0;
  for (const [reviewerId, sources] of byReviewer) {
    const v1 = exportV1(reviewerId, dataset, sources, includeDrafts);
    if (!v1.reviews.length) continue;
    reviews += v1.reviews.length;
    submitted += v1.reviews.filter((r) => r.submittedAt !== null).length;
    write(legacyFileName(reviewerId, 'json'), toJson(v1));
    write(legacyFileName(reviewerId, 'csv'), toCsv(v1));
  }
  write(`draftly-export-v2-${o.datasetVersion}.json`, toJson(exportV2(dataset, byReviewer, includeDrafts)));

  const manifest: ExportManifest = {
    exportManifestVersion: 1,
    ...dataset,
    exportedAt: new Date().toISOString(),
    filters: { includeDrafts },
    ordering: 'Labels and suggestions follow question citation order, then IRAC order (decision D9, pending research lead confirmation). Missing authorities keep their entered order.',
    counts: { reviewers: files.filter((f) => f.name.endsWith('.json') && f.name.startsWith('draftly-review-')).length, reviews, submitted, drafts: reviews - submitted },
    files,
  };
  writeFileSync(join(o.outDir, 'manifest.json'), JSON.stringify(manifest, null, 2), { mode: 0o600, flag: 'wx' });
  return manifest;
}
