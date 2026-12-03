// T12 export fidelity (emulator): reviews written through the client SDK under
// the real rules, exported by the operator script, compared with legacy
// review.js exportData()/toCsv() on the same data.
import { mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { doc, getDoc, setDoc, Timestamp as ClientTimestamp, type Firestore } from 'firebase/firestore';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import * as legacy from '../../../application/review.js';
import { isoNanos, validation, type ReviewFields } from '@draftly-portal/contract';
import { aidOf, citationIds, createDraft, DS, dbAs, PROJECT_ID, seed, startEnv, submit, toStored, USERS } from '../../firebase/tests/support/env.ts';
import { randomReview, rng, sortedJson } from '../../contract/test/random.ts';
import { exportResearch } from '../src/export.ts';
import { OperatorError } from '../src/lib/guard.ts';
import { sha256 } from '../src/lib/serialize.ts';

let env: RulesTestEnvironment;
const QUESTIONS = Array.from({ length: 12 }, (_, i) => ({ qid: `TE${String(i).padStart(3, '0')}-Q01`, n: [0, 1, 3, 5, 28, 2][i % 6] as number }));
const REVIEWERS = [USERS.a, USERS.b] as const;
type Written = { qid: string; review: ReviewFields; submitted: boolean };
const written = new Map<string, Written[]>();

/** Make a random review legacy-valid while keeping its random content. */
function repair(f: ReviewFields, C: string[], r: () => number): ReviewFields {
  const verdicts = ['Approve', 'Needs changes', 'Unsure'];
  const v = verdicts[Math.floor(r() * 3)] as string;
  const out: ReviewFields = { ...f, verdict: v, statutesOnly: ['Yes', 'No', 'Unsure'][Math.floor(r() * 3)] as string };
  out.labels = { ...f.labels };
  for (const c of C) out.labels[c] ??= 'Supporting';
  if (v !== 'Approve' && !out.note.trim()) out.note = `${out.note}note`;
  out.missing = v === 'Approve' ? [] : f.missing.map((m) => (m.reason.trim() ? m : { ...m, reason: `${m.reason}reason` }));
  return out;
}

const tmp = (label: string) => mkdtempSync(join(tmpdir(), `draftly-${label}-`));
const clientRead = async (path: string) => {
  let data: Record<string, unknown> = {};
  await env.withSecurityRulesDisabled(async (c) => {
    data = (await getDoc(doc(c.firestore() as unknown as Firestore, path))).data() as Record<string, unknown>;
  });
  return data;
};

beforeAll(async () => {
  env = await startEnv();
  await env.clearFirestore();
  await seed(env, { questions: QUESTIONS, assignments: REVIEWERS.flatMap((u) => QUESTIONS.map((q) => ({ qid: q.qid, uid: u.uid }))) });
  const r = rng(4242);
  for (const u of REVIEWERS) {
    const db = dbAs(env, u === USERS.a ? 'a' : 'b');
    const list: Written[] = [];
    for (const q of QUESTIONS) {
      const explicit = u === USERS.a && q.qid === 'TE001-Q01';
      if (r() < 0.15 && !explicit) continue; // not started
      const C = citationIds(q.qid, q.n);
      const submitted = r() < 0.65;
      let review = randomReview(r, C);
      if (submitted) review = repair(review, C, r);
      if (explicit) {
        // explicit D4 case: blank and whitespace-only suggestions, plus a formula-like note
        review = { ...repair(review, C, r), verdict: 'Needs changes', note: '=HYPERLINK("http://example.test")', suggestions: { issue: '', rule: '   ', application: 'real text' } };
      }
      if (submitted || explicit) {
        expect(validation(review, C.map((id) => ({ id })))).toBe('');
        await submit(db, { uid: u.uid, qid: q.qid }, toStored(review));
        list.push({ qid: q.qid, review, submitted: true });
      } else {
        await createDraft(db, { uid: u.uid, qid: q.qid }, toStored(review));
        list.push({ qid: q.qid, review, submitted: false });
      }
    }
    written.set(u.uid, list);
  }
}, 300_000);
afterAll(async () => {
  await env.cleanup();
});

async function expectedLegacy(uid: string, reviewerId: string, includeDrafts: boolean) {
  const ds = await clientRead(`datasets/${DS}`);
  const map: Record<string, ReviewFields & { updatedAt: string | null; submittedAt: string | null }> = {};
  for (const w of written.get(uid) ?? []) {
    if (!w.submitted && !includeDrafts) continue;
    const stored = await clientRead(`reviews/${aidOf(w.qid, uid)}`);
    const iso = (t: unknown) => (t ? (t as ClientTimestamp).toDate().toISOString() : null);
    map[w.qid] = { ...w.review, updatedAt: iso(stored.updatedAt), submittedAt: iso(stored.submittedAt) };
  }
  const dataset = { fingerprint: ds.corpusFingerprint, draftVersion: ds.draftVersion, guidelineVersion: ds.guidelineVersion, questions: QUESTIONS.map((q) => ({ id: q.qid, matter: `TM${q.qid.slice(2, 5)}` })) };
  return legacy.exportData(reviewerId, dataset, map);
}

describe('[T12] research export fidelity against legacy review.js', () => {
  let out: string;
  beforeAll(async () => {
    out = join(tmp('export'), 'run1');
    await exportResearch({ projectId: PROJECT_ID, datasetVersion: DS, outDir: out });
  });

  for (const u of REVIEWERS) {
    it(`[T12][FR-042][SRS-6.1] ${u.uid}: v1 JSON equals legacy exportData() on the same reviews (submitted only)`, async () => {
      const rid = u.uid.toUpperCase();
      const actual = JSON.parse(readFileSync(join(out, `draftly-review-${rid}.json`), 'utf8')) as { reviews: Array<Record<string, unknown>> };
      const expected = await expectedLegacy(u.uid, rid, false);
      expect(sortedJson(actual)).toBe(sortedJson(expected));
      expect(actual.reviews.map((r) => Object.keys(r))).toEqual(expected.reviews.map((r: object) => Object.keys(r)));
      expect(readFileSync(join(out, `draftly-review-${rid}.json`), 'utf8')).toBe(JSON.stringify(actual, null, 2));
    });

    it(`[T12][FR-042][D9] ${u.uid}: CSV equals legacy toCsv() byte for byte on the exported data, and row-for-row on legacy data`, async () => {
      const rid = u.uid.toUpperCase();
      const csv = readFileSync(join(out, `draftly-review-${rid}.csv`), 'utf8');
      const json = JSON.parse(readFileSync(join(out, `draftly-review-${rid}.json`), 'utf8'));
      expect(csv).toBe(legacy.toCsv(json));
      const rows = (s: string) => s.split('\r\n').sort();
      expect(rows(csv)).toEqual(rows(legacy.toCsv(await expectedLegacy(u.uid, rid, false))));
    });
  }

  it('[T12][D4] blank suggestions are kept in JSON and omitted from CSV, exactly as legacy', () => {
    const json = JSON.parse(readFileSync(join(out, 'draftly-review-REV-A.json'), 'utf8')) as { reviews: Array<{ questionId: string; suggestions: Record<string, string> }> };
    const r = json.reviews.find((x) => x.questionId === 'TE001-Q01');
    expect(r?.suggestions).toEqual({ issue: '', rule: '   ', application: 'real text' });
    const csv = readFileSync(join(out, 'draftly-review-REV-A.csv'), 'utf8');
    const rowsFor = csv.split('\r\n').filter((l) => l.includes('"TE001-Q01"') && l.includes('"suggestion"'));
    expect(rowsFor).toHaveLength(1);
    expect(rowsFor[0]).toContain('"application"');
  });

  it('[T12][NFR-12] formula-like text is neutralised in CSV and exact in JSON', () => {
    const csv = readFileSync(join(out, 'draftly-review-REV-A.csv'), 'utf8');
    expect(csv).toContain('"\'=HYPERLINK(""http://example.test"")"');
    expect(readFileSync(join(out, 'draftly-review-REV-A.json'), 'utf8')).toContain('"note": "=HYPERLINK(\\"http://example.test\\")"');
  });

  it('[T12][NFR-14][D9] exports are deterministic: a second export is byte-identical', async () => {
    const out2 = join(tmp('export'), 'run2');
    await exportResearch({ projectId: PROJECT_ID, datasetVersion: DS, outDir: out2 });
    for (const f of readdirSync(out).filter((n) => n !== 'manifest.json')) {
      expect(readFileSync(join(out2, f), 'utf8'), f).toBe(readFileSync(join(out, f), 'utf8'));
    }
  });

  it('[T12][FR-042][NFR-14] manifest reconciles counts and file checksums; dataset provenance preserved', async () => {
    const m = JSON.parse(readFileSync(join(out, 'manifest.json'), 'utf8'));
    const ds = await clientRead(`datasets/${DS}`);
    expect([m.datasetVersion, m.corpusFingerprint, m.draftVersion, m.guidelineVersion]).toEqual([DS, ds.corpusFingerprint, ds.draftVersion, ds.guidelineVersion]);
    const submitted = [...written.values()].flat().filter((w) => w.submitted).length;
    expect(m.counts).toEqual({ reviewers: 2, reviews: submitted, submitted, drafts: 0 });
    for (const f of m.files) expect(sha256(readFileSync(join(out, f.name), 'utf8')), f.name).toBe(f.sha256);
    expect(m.filters).toEqual({ includeDrafts: false });
  });

  it('[T12][FR-043] drafts are excluded by default and included only on request, marked with submittedAt null', async () => {
    const out3 = join(tmp('export'), 'drafts');
    const m = await exportResearch({ projectId: PROJECT_ID, datasetVersion: DS, outDir: out3, includeDrafts: true });
    const drafts = [...written.values()].flat().filter((w) => !w.submitted).length;
    expect(m.counts.drafts).toBe(drafts);
    for (const u of REVIEWERS) {
      const rid = u.uid.toUpperCase();
      const actual = JSON.parse(readFileSync(join(out3, `draftly-review-${rid}.json`), 'utf8'));
      expect(sortedJson(actual)).toBe(sortedJson(await expectedLegacy(u.uid, rid, true)));
    }
  });

  it('[T12][FR-034][FR-045] canonical v2 keeps exact timestamps, state, revision and dataset version', async () => {
    const v2 = JSON.parse(readFileSync(join(out, `draftly-export-v2-${DS}.json`), 'utf8'));
    expect(v2.schemaVersion).toBe(2);
    expect(v2.datasetVersion).toBe(DS);
    for (const r of v2.reviews) {
      const uid = r.reviewerId === 'REV-A' ? USERS.a.uid : USERS.b.uid;
      const stored = await clientRead(`reviews/${aidOf(r.questionId, uid)}`);
      expect(r.updatedAtExact).toBe(isoNanos(stored.updatedAt as ClientTimestamp));
      expect(r.submittedAtExact).toBe(isoNanos(stored.submittedAt as ClientTimestamp));
      expect([r.state, r.revision]).toEqual([stored.state, stored.revision]);
    }
  });

  it('[T12][NFR-03][SRS-6.1] exports contain pseudonyms only, never emails or UIDs', () => {
    for (const f of readdirSync(out)) {
      const text = readFileSync(join(out, f), 'utf8');
      expect(text, f).not.toContain('@example.test');
      expect(text, f).not.toContain('"rev-a"');
    }
  });
});

describe('[T12] export refusals', () => {
  it('[T12][NFR-02] refuses an output directory inside the Git work tree', async () => {
    await expect(exportResearch({ projectId: PROJECT_ID, datasetVersion: DS, outDir: join(process.cwd(), 'exports', 'x') })).rejects.toMatchObject({ code: 'INSIDE_GIT' });
  });

  it('[T12] refuses a non-empty output directory', async () => {
    const dir = tmp('nonempty');
    writeFileSync(join(dir, 'keep.txt'), 'x');
    await expect(exportResearch({ projectId: PROJECT_ID, datasetVersion: DS, outDir: dir })).rejects.toBeInstanceOf(OperatorError);
  });

  it('[T12][NFR-03] refuses to export reviews of an account without a pseudonymous reviewer ID', async () => {
    await env.withSecurityRulesDisabled(async (c) => {
      const db = c.firestore() as unknown as Firestore;
      await setDoc(doc(db, `users/${USERS.b.uid}`), { email: USERS.b.email, status: 'active', statusRevision: 1, createdAt: ClientTimestamp.now() });
    });
    await expect(exportResearch({ projectId: PROJECT_ID, datasetVersion: DS, outDir: join(tmp('nopseudo'), 'o') })).rejects.toMatchObject({ code: 'NO_PSEUDONYM' });
  });
});
