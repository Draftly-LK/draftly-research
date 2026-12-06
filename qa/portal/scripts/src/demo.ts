// Local demo data (Phase 06): synthetic reviewer assignments and a few synthetic reviews over the
// imported dataset, so the reviewer dashboard can be inspected. Emulator only. The reviews are
// clearly marked as synthetic and are not legal assessments.
import { Timestamp, type Firestore } from "firebase-admin/firestore";
import { assignmentId, blankFields, toStored, validation, type QuestionDoc, type ReviewFields } from "@draftly-portal/contract";
import { adminDb } from "./lib/firestore.ts";
import { assertEmulatorTarget, OperatorError } from "./lib/guard.ts";
import type { Artifact } from "./dataset/artifact.ts";

export const DEMO_NOTE = "Synthetic demo record for local testing. Not a legal assessment.";

/** Question positions (legacy order 0 to 143) assigned to each synthetic account. */
export const DEMO_PLAN = {
  "demo-reviewer-1": {
    active: [0, 5, 12, 20, 33, 47, 61, 78, 95, 120],
    revoked: [130],
    submitted: [0, 12, 33],
    drafts: [5, 47],
  },
  "demo-reviewer-2": { active: [5, 12, 101, 131, 140, 143], revoked: [], submitted: [], drafts: [101] },
  "demo-suspended": { active: [2, 3, 4], revoked: [], submitted: [], drafts: [] },
} as const satisfies Record<string, { active: readonly number[]; revoked: readonly number[]; submitted: readonly number[]; drafts: readonly number[] }>;

const ASSIGNED_BY = "demo-admin";
const HOUR = 3_600_000;

function submittedFields(q: QuestionDoc): ReviewFields {
  const f = blankFields();
  f.verdict = "Unsure";
  f.statutesOnly = "Unsure";
  f.note = DEMO_NOTE;
  for (const id of q.citationIds) f.labels[id] = "Supporting";
  return f;
}

function draftFields(q: QuestionDoc): ReviewFields {
  const f = blankFields();
  f.note = DEMO_NOTE;
  const first = q.citationIds[0];
  if (first) f.labels[first] = "Supporting";
  return f;
}

/**
 * Delete the demo accounts' assignments and reviews that the new plan does not write, and every
 * audit event about them (assign, revoke, submit), so a reseed starts clean. Audit IDs are
 * deterministic, so a leftover event would otherwise block the same action after a reseed.
 */
async function clearDemoWork(db: Firestore, uids: readonly string[], keep: ReadonlySet<string>): Promise<number> {
  const paths: string[] = [];
  for (const col of ["assignments", "reviews"]) {
    const snap = await db.collection(col).where("uid", "in", [...uids]).get();
    for (const d of snap.docs) {
      if (!keep.has(`${col}/${d.id}`)) paths.push(`${col}/${d.id}`);
      if (col !== "assignments") continue;
      for (const prefix of ["assign", "revoke", "submit"]) {
        const event = `audit/${prefix}__${d.id}`;
        if (!keep.has(event)) paths.push(event);
      }
    }
  }
  for (let i = 0; i < paths.length; i += 400) {
    const batch = db.batch();
    for (const path of paths.slice(i, i + 400)) batch.delete(db.doc(path));
    await batch.commit();
  }
  return paths.length;
}

export interface DemoDataReport {
  datasetVersion: string;
  assignments: Record<string, { active: number; revoked: number; submitted: number; drafts: number }>;
  writes: number;
}

/** Reset the demo accounts' assignments and reviews for one imported dataset version. */
export async function seedDemoData(projectId: string, art: Artifact, now = Date.now()): Promise<DemoDataReport> {
  assertEmulatorTarget(projectId);
  const db = adminDb(projectId);
  const v = art.manifest.datasetVersion;
  const ds = await db.doc(`datasets/${v}`).get();
  if (ds.get("state") !== "active") throw new OperatorError(`Dataset ${v} is not active; import it first.`, "DATASET_NOT_ACTIVE");
  const questions = art.dataset.questions;
  const at = (hoursAgo: number) => Timestamp.fromMillis(now - hoursAgo * HOUR);
  const writes: Array<{ path: string; data: Record<string, unknown> }> = [];
  const report: DemoDataReport = { datasetVersion: v, assignments: {}, writes: 0 };

  for (const [uid, plan] of Object.entries(DEMO_PLAN)) {
    const ordered = [...plan.active, ...plan.revoked];
    ordered.forEach((pos, i) => {
      const q = questions[pos];
      if (!q) throw new OperatorError(`Demo plan refers to question position ${pos}, which does not exist.`, "DEMO_PLAN");
      const aid = assignmentId(v, q.id, uid);
      const active = (plan.active as readonly number[]).includes(pos);
      const assignedAt = at(72 - i);
      writes.push({
        path: `assignments/${aid}`,
        data: { uid, datasetVersion: v, questionId: q.id, guidelineVersion: art.manifest.guidelineVersion, citationIds: q.citationIds, matter: q.matter, order: q.order, active, assignedBy: ASSIGNED_BY, assignedAt },
      });
      writes.push({ path: `audit/assign__${aid}`, data: { actor: ASSIGNED_BY, action: "assign", target: aid, at: assignedAt } });
      if (!active) writes.push({ path: `audit/revoke__${aid}`, data: { actor: ASSIGNED_BY, action: "revoke", target: aid, at: at(30) } });

      const submitted = (plan.submitted as readonly number[]).includes(pos);
      const draft = (plan.drafts as readonly number[]).includes(pos);
      if (!submitted && !draft) return;
      const fields = submitted ? submittedFields(q) : draftFields(q);
      if (submitted && validation(fields, q.citations) !== "") throw new OperatorError(`Demo review for ${q.id} would not pass validation.`, "DEMO_PLAN");
      const updatedAt = at(submitted ? 24 - i : 2 + i);
      writes.push({
        path: `reviews/${aid}`,
        data: {
          uid, datasetVersion: v, questionId: q.id, guidelineVersion: art.manifest.guidelineVersion,
          state: submitted ? "submitted" : "draft",
          revision: submitted ? 3 : 2,
          ...toStored(fields),
          createdAt: at(48 - i),
          updatedAt,
          submittedAt: submitted ? updatedAt : null,
        },
      });
      if (submitted) writes.push({ path: `audit/submit__${aid}`, data: { actor: uid, action: "submit", target: aid, at: updatedAt } });
    });
    report.assignments[uid] = { active: plan.active.length, revoked: plan.revoked.length, submitted: plan.submitted.length, drafts: plan.drafts.length };
  }

  await clearDemoWork(db, Object.keys(DEMO_PLAN), new Set(writes.map((w) => w.path)));
  for (let i = 0; i < writes.length; i += 400) {
    const batch = db.batch();
    for (const w of writes.slice(i, i + 400)) batch.set(db.doc(w.path), w.data);
    await batch.commit();
  }
  report.writes = writes.length;
  return report;
}
