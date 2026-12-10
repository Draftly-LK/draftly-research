// Administration data access (Phase 08; ARCHITECTURE.md 13.6; DATABASE_DESIGN.md 3.7, 3.8, 8).
// Reads are on demand, never live listeners (NFR-11): counts use count() aggregation, lists are
// paginated. Every write is one atomic batch with its deterministic audit event, exactly as the
// rules require; the rules, not this file, are the security boundary.
import {
  auditDocSchema,
  auditIds,
  assignmentDocSchema,
  assignmentId,
  datasetDocSchema,
  questionDocSchema,
  reviewerIdPath,
  userProfileSchema,
} from "@draftly-portal/contract";
import {
  collection,
  doc,
  getCountFromServer,
  getDoc,
  getDocFromServer,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  startAfter,
  where,
  writeBatch,
  type DocumentData,
  type Query,
  type QueryConstraint,
  type QueryDocumentSnapshot,
} from "firebase/firestore";
import { DuplicateReviewerIdError, PAGE_SIZE, StaleAccountError, type AdminBackend } from "@/lib/admin/backend";
import type {
  AdminUser,
  AssignmentRow,
  AuditEntry,
  DatasetSummary,
  Page,
  PreviewItem,
  QuestionSummary,
  ReviewerProgress,
} from "@/lib/admin/model";
import { errorCode } from "@/lib/errors";
import { firestore } from "@/lib/firebase";
import { millisOf } from "./model";
import { readMeter, writeMeter } from "./read-meter";

const db = () => firestore();

async function count(kind: string, q: Query): Promise<number> {
  const snap = await getCountFromServer(q);
  // Billed as one read per started 1,000 index entries (NFR-11).
  readMeter.count(kind, Math.max(1, Math.ceil(snap.data().count / 1000)));
  return snap.data().count;
}

async function docs(kind: string, q: Query) {
  const snap = await getDocs(q);
  readMeter.count(kind, snap.size);
  return snap.docs;
}

function toUser(id: string, data: DocumentData): AdminUser | null {
  const p = userProfileSchema.safeParse(data);
  if (!p.success) return null;
  return {
    uid: id,
    email: p.data.email,
    displayName: p.data.displayName ?? null,
    status: p.data.status,
    statusRevision: p.data.statusRevision,
    reviewerId: p.data.reviewerId ?? null,
    createdAtMs: millisOf(p.data.createdAt),
    adminRole: p.data.adminRole === true,
    relinkedTo: p.data.relinkedTo ?? null,
  };
}

function toDataset(data: DocumentData): DatasetSummary | null {
  const p = datasetDocSchema.safeParse(data);
  if (!p.success) return null;
  const d = p.data;
  return {
    datasetVersion: d.datasetVersion,
    state: d.state,
    status: d.status,
    guidelineVersion: d.guidelineVersion,
    corpusFingerprint: d.corpusFingerprint,
    draftVersion: d.draftVersion,
    contentHash: d.contentHash,
    corpusSource: d.corpusSource,
    sourceCommit: typeof data.sourceCommit === "string" ? data.sourceCommit : null,
    documentCount: typeof data.documentCount === "number" ? data.documentCount : null,
    counts: d.counts,
    stagedAtMs: millisOf(data.stagedAt),
    activatedAtMs: millisOf(data.activatedAt),
  };
}

function toQuestion(data: DocumentData): QuestionSummary | null {
  const p = questionDocSchema.safeParse(data);
  if (!p.success) return null;
  return { id: p.data.id, matter: p.data.matter, order: p.data.order, citationIds: p.data.citationIds };
}

function page<T>(rows: QueryDocumentSnapshot[], items: T[]): Page<T> {
  return { items, next: rows.length === PAGE_SIZE ? rows[rows.length - 1] : null };
}

function after(cursor: unknown): QueryConstraint[] {
  return cursor ? [startAfter(cursor as QueryDocumentSnapshot)] : [];
}

async function reviewerProgress(v: string, u: AdminUser): Promise<ReviewerProgress> {
  const a = collection(db(), "assignments");
  const r = collection(db(), "reviews");
  const [activeAssignments, submitted, drafts, latest] = await Promise.all([
    count(
      "admin-count",
      query(a, where("uid", "==", u.uid), where("datasetVersion", "==", v), where("active", "==", true)),
    ),
    count(
      "admin-count",
      query(r, where("uid", "==", u.uid), where("datasetVersion", "==", v), where("state", "==", "submitted")),
    ),
    count(
      "admin-count",
      query(r, where("uid", "==", u.uid), where("datasetVersion", "==", v), where("state", "==", "draft")),
    ),
    docs(
      "admin-last-activity",
      query(r, where("uid", "==", u.uid), where("datasetVersion", "==", v), orderBy("updatedAt", "desc"), limit(1)),
    ),
  ]);
  return {
    uid: u.uid,
    reviewerId: u.reviewerId,
    status: u.status,
    activeAssignments,
    submitted,
    drafts,
    lastActivityMs: latest[0] ? millisOf(latest[0].get("updatedAt")) : null,
  };
}

export const firebaseAdminBackend: AdminBackend = {
  async listUsers() {
    const rows = await docs("admin-users", query(collection(db(), "users"), orderBy("createdAt", "asc")));
    return rows.map((d) => toUser(d.id, d.data())).filter((u): u is AdminUser => u !== null);
  },

  async listDatasets() {
    const rows = await docs("admin-datasets", collection(db(), "datasets"));
    return rows
      .map((d) => toDataset(d.data()))
      .filter((d): d is DatasetSummary => d !== null)
      .sort((x, y) => (y.activatedAtMs ?? y.stagedAtMs ?? 0) - (x.activatedAtMs ?? x.stagedAtMs ?? 0));
  },

  async progress(v, users) {
    const a = collection(db(), "assignments");
    const r = collection(db(), "reviews");
    const [assignments, activeAssignments, submitted, drafts, pendingApprovals] = await Promise.all([
      count("admin-count", query(a, where("datasetVersion", "==", v))),
      count("admin-count", query(a, where("datasetVersion", "==", v), where("active", "==", true))),
      count("admin-count", query(r, where("datasetVersion", "==", v), where("state", "==", "submitted"))),
      count("admin-count", query(r, where("datasetVersion", "==", v), where("state", "==", "draft"))),
      count("admin-count", query(collection(db(), "users"), where("status", "==", "pending"))),
    ]);
    // Reviewers with a pseudonym (active or suspended); pending accounts cannot hold assignments.
    const reviewers = users.filter((u) => u.status !== "pending" && u.reviewerId !== null && !u.adminRole);
    const rows = await Promise.all(reviewers.map((u) => reviewerProgress(v, u)));
    return {
      datasetVersion: v,
      totals: { assignments, activeAssignments, submitted, drafts, pendingApprovals },
      reviewers: rows.sort((x, y) => (x.reviewerId ?? "").localeCompare(y.reviewerId ?? "")),
      refreshedAtMs: Date.now(),
    };
  },

  async questionPage(v, cursor) {
    const rows = await docs(
      "admin-questions",
      query(collection(db(), `datasets/${v}/questions`), orderBy("order"), ...after(cursor), limit(PAGE_SIZE)),
    );
    return page(
      rows,
      rows.map((d) => toQuestion(d.data())).filter((q): q is QuestionSummary => q !== null),
    );
  },

  async coverage(v, cursor) {
    const p = await this.questionPage(v, cursor);
    const a = collection(db(), "assignments");
    const r = collection(db(), "reviews");
    const items = await Promise.all(
      p.items.map(async (q) => ({
        ...q,
        activeAssignments: await count(
          "admin-count",
          query(a, where("datasetVersion", "==", v), where("questionId", "==", q.id), where("active", "==", true)),
        ),
        submitted: await count(
          "admin-count",
          query(
            r,
            where("datasetVersion", "==", v),
            where("questionId", "==", q.id),
            where("state", "==", "submitted"),
          ),
        ),
      })),
    );
    return { items, next: p.next };
  },

  async preview(v, uid, ids) {
    return Promise.all(
      ids.map(async (questionId): Promise<PreviewItem> => {
        const [qs, as] = await Promise.all([
          getDoc(doc(db(), `datasets/${v}/questions/${questionId}`)),
          getDocFromServer(doc(db(), "assignments", assignmentId(v, questionId, uid))),
        ]);
        readMeter.count("admin-preview", 2);
        const question = qs.exists() ? toQuestion(qs.data()) : null;
        if (!question) return { questionId, kind: "unknown" };
        if (as.exists()) return { questionId, kind: as.get("active") === true ? "assigned" : "revoked", question };
        return { questionId, kind: "new", question };
      }),
    );
  },

  async assign(adminUid, dataset, uid, question) {
    const aid = assignmentId(dataset.datasetVersion, question.id, uid);
    const batch = writeBatch(db());
    batch.set(doc(db(), "assignments", aid), {
      uid,
      datasetVersion: dataset.datasetVersion,
      questionId: question.id,
      guidelineVersion: dataset.guidelineVersion,
      citationIds: question.citationIds,
      matter: question.matter,
      order: question.order,
      active: true,
      assignedBy: adminUid,
      assignedAt: serverTimestamp(),
    });
    batch.set(doc(db(), "audit", auditIds.assign(aid)), {
      actor: adminUid,
      action: "assign",
      target: aid,
      at: serverTimestamp(),
    });
    try {
      await batch.commit();
      writeMeter.count("admin-assign", 2);
      return { kind: "created" };
    } catch (error) {
      // A concurrent admin (or an earlier run) may have created it: report that, not a failure.
      const existing = await getDocFromServer(doc(db(), "assignments", aid)).catch(() => null);
      readMeter.count("admin-assign-check", 1);
      if (existing?.exists()) {
        return { kind: "skipped", reason: existing.get("active") === true ? "already assigned" : "revoked earlier" };
      }
      return { kind: "failed", code: errorCode(error) };
    }
  },

  async revoke(adminUid, aid) {
    const batch = writeBatch(db());
    batch.update(doc(db(), "assignments", aid), { active: false });
    batch.set(doc(db(), "audit", auditIds.revoke(aid)), {
      actor: adminUid,
      action: "revoke",
      target: aid,
      at: serverTimestamp(),
    });
    try {
      await batch.commit();
      writeMeter.count("admin-revoke", 2);
      return { kind: "created" };
    } catch (error) {
      const current = await getDocFromServer(doc(db(), "assignments", aid)).catch(() => null);
      readMeter.count("admin-revoke-check", 1);
      if (current?.exists() && current.get("active") === false) return { kind: "skipped", reason: "already revoked" };
      return { kind: "failed", code: errorCode(error) };
    }
  },

  async assignmentsOf(v, uid) {
    const [as, rs] = await Promise.all([
      docs(
        "admin-assignments",
        query(collection(db(), "assignments"), where("uid", "==", uid), where("datasetVersion", "==", v)),
      ),
      docs(
        "admin-reviews",
        query(collection(db(), "reviews"), where("uid", "==", uid), where("datasetVersion", "==", v)),
      ),
    ]);
    const reviews = new Map(rs.map((d) => [d.id, d]));
    const rows: AssignmentRow[] = [];
    for (const d of as) {
      const a = assignmentDocSchema.safeParse(d.data());
      if (!a.success) continue;
      const r = reviews.get(d.id);
      const state = r?.get("state");
      rows.push({
        id: d.id,
        questionId: a.data.questionId,
        active: a.data.active,
        assignedAtMs: millisOf(a.data.assignedAt),
        reviewState: state === "submitted" || state === "draft" ? state : "none",
        reviewUpdatedAtMs: r ? millisOf(r.get("updatedAt")) : null,
      });
    }
    return rows.sort((x, y) => x.questionId.localeCompare(y.questionId));
  },

  async changeAccount(adminUid, c) {
    // Fresh state from the server: the rules need revision + 1, and the admin decided on `from`.
    const ref = doc(db(), "users", c.uid);
    const current = await getDocFromServer(ref);
    readMeter.count("admin-account-check", 1);
    if (!current.exists() || current.get("status") !== c.from || current.get("statusRevision") !== c.expectedRevision) {
      throw new StaleAccountError();
    }
    const revision = c.expectedRevision + 1;
    const newId = c.reviewerId && !current.get("reviewerId") ? c.reviewerId : undefined;
    if (newId) {
      // The registry decides (rules); these reads only give a clear message before writing.
      const [claimed, holders] = await Promise.all([
        getDocFromServer(doc(db(), reviewerIdPath(newId))),
        getDocs(query(collection(db(), "users"), where("reviewerId", "==", newId), limit(1))),
      ]);
      readMeter.count("admin-reviewer-id-check", 1 + Math.max(1, holders.size));
      if (claimed.exists() || !holders.empty) throw new DuplicateReviewerIdError();
    }
    const batch = writeBatch(db());
    batch.update(ref, { status: c.to, statusRevision: revision, ...(newId ? { reviewerId: newId } : {}) });
    if (newId) batch.set(doc(db(), reviewerIdPath(newId)), { uid: c.uid });
    const reason = c.reason?.trim();
    batch.set(doc(db(), "audit", auditIds.user(c.uid, revision)), {
      actor: adminUid,
      action: "user",
      target: c.uid,
      at: serverTimestamp(),
      detail: { from: c.from, to: c.to, ...(reason ? { reason } : {}) },
    });
    try {
      await batch.commit();
      writeMeter.count("admin-account", newId ? 3 : 2);
    } catch (error) {
      // Re-check: a concurrent change or a pseudonym claimed meanwhile is the usual cause.
      const after = await getDocFromServer(ref).catch(() => null);
      if (after && after.get("statusRevision") !== c.expectedRevision) throw new StaleAccountError();
      if (newId && (await getDocFromServer(doc(db(), reviewerIdPath(newId))).catch(() => null))?.exists()) {
        throw new DuplicateReviewerIdError();
      }
      throw error;
    }
  },

  async auditPage(action, cursor) {
    const filters: QueryConstraint[] = action ? [where("action", "==", action)] : [];
    const rows = await docs(
      "admin-audit",
      query(collection(db(), "audit"), ...filters, orderBy("at", "desc"), ...after(cursor), limit(PAGE_SIZE)),
    );
    const items: AuditEntry[] = [];
    for (const d of rows) {
      const p = auditDocSchema.safeParse(d.data());
      if (!p.success) continue;
      items.push({
        id: d.id,
        actor: p.data.actor,
        action: p.data.action,
        target: p.data.target,
        atMs: millisOf(p.data.at),
        detail: p.data.detail ?? null,
      });
    }
    return page(rows, items);
  },
};
