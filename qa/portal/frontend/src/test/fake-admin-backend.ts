// In-memory AdminBackend for component tests (Phase 08). Mirrors the rules that matter to the UI:
// pseudonyms are unique, revisions must match, revoked assignments cannot be re-created.
import { assignmentId } from "@draftly-portal/contract";
import { vi } from "vitest";
import { DuplicateReviewerIdError, StaleAccountError, type AdminBackend } from "@/lib/admin/backend";
import type { AdminUser, AssignmentRow, AuditEntry, DatasetSummary, QuestionSummary } from "@/lib/admin/model";
import { V } from "./fake-reviewer-data";

export const ADMIN_UID = "user-a";

export const DATASET: DatasetSummary = {
  datasetVersion: V,
  state: "active",
  status: "unverified",
  guidelineVersion: "1",
  corpusFingerprint: "f".repeat(64),
  draftVersion: "d".repeat(64),
  contentHash: "c".repeat(64),
  corpusSource: "firestore",
  sourceCommit: "abc1234",
  documentCount: 900,
  counts: {
    questions: 3,
    matters: 3,
    instruments: 2,
    sections: 10,
    citations: 6,
    distinctCitationIds: 6,
    claims: 9,
    facts: 12,
    questionsWithBlocker: 1,
  },
  stagedAtMs: 1_765_000_000_000,
  activatedAtMs: 1_765_000_100_000,
};

export const QUESTIONS: QuestionSummary[] = [
  { id: "M001-Q01", matter: "M001", order: 0, citationIds: ["P1", "P2"] },
  { id: "M002-Q01", matter: "M002", order: 1, citationIds: ["P3"] },
  { id: "M003-Q01", matter: "M003", order: 2, citationIds: [] },
];

export function adminUser(uid: string, extra: Partial<AdminUser> = {}): AdminUser {
  return {
    uid,
    email: `${uid}@example.test`,
    displayName: null,
    status: "active",
    statusRevision: 1,
    reviewerId: null,
    createdAtMs: 1_765_000_000_000,
    adminRole: false,
    relinkedTo: null,
    ...extra,
  };
}

export function fakeAdminBackend() {
  const users: AdminUser[] = [
    adminUser(ADMIN_UID, { reviewerId: "A01", adminRole: true }),
    adminUser("rev-1", { reviewerId: "R01" }),
    adminUser("rev-3", { reviewerId: "R03", status: "suspended" }),
    adminUser("applicant", { status: "pending", statusRevision: 0, displayName: "Applicant Person" }),
  ];
  const assignments = new Map<string, { uid: string; questionId: string; active: boolean }>([
    [assignmentId(V, "M001-Q01", "rev-1"), { uid: "rev-1", questionId: "M001-Q01", active: true }],
    [assignmentId(V, "M003-Q01", "rev-1"), { uid: "rev-1", questionId: "M003-Q01", active: false }],
  ]);
  const audit: AuditEntry[] = [
    {
      id: "assign__x",
      actor: ADMIN_UID,
      action: "assign",
      target: assignmentId(V, "M001-Q01", "rev-1"),
      atMs: 2,
      detail: null,
    },
    { id: "admin-grant__a", actor: "operator", action: "admin-grant", target: ADMIN_UID, atMs: 1, detail: null },
  ];
  const backend: AdminBackend = {
    listUsers: vi.fn(async () => users.map((u) => ({ ...u }))),
    listDatasets: vi.fn(async () => [DATASET]),
    progress: vi.fn(async (v: string, us: readonly AdminUser[]) => ({
      datasetVersion: v,
      totals: { assignments: 20, activeAssignments: 19, submitted: 3, drafts: 3, pendingApprovals: 1 },
      reviewers: us
        .filter((u) => u.status !== "pending" && u.reviewerId)
        .map((u) => ({
          uid: u.uid,
          reviewerId: u.reviewerId,
          status: u.status,
          activeAssignments: u.uid === "rev-1" ? 10 : 0,
          submitted: u.uid === "rev-1" ? 3 : 0,
          drafts: u.uid === "rev-1" ? 2 : 0,
          lastActivityMs: null,
        })),
      refreshedAtMs: 1_765_000_200_000,
    })),
    coverage: vi.fn(async () => ({
      items: QUESTIONS.map((q) => ({ ...q, activeAssignments: q.id === "M001-Q01" ? 1 : 0, submitted: 0 })),
      next: null,
    })),
    questionPage: vi.fn(async () => ({ items: QUESTIONS, next: null })),
    preview: vi.fn(async (v: string, uid: string, ids: readonly string[]) =>
      ids.map((questionId) => {
        const question = QUESTIONS.find((q) => q.id === questionId);
        if (!question) return { questionId, kind: "unknown" as const };
        const a = assignments.get(assignmentId(v, questionId, uid));
        if (a) return { questionId, kind: a.active ? ("assigned" as const) : ("revoked" as const), question };
        return { questionId, kind: "new" as const, question };
      }),
    ),
    assign: vi.fn(async (_admin: string, d: DatasetSummary, uid: string, q: QuestionSummary) => {
      const aid = assignmentId(d.datasetVersion, q.id, uid);
      if (assignments.has(aid)) return { kind: "skipped" as const, reason: "already assigned" };
      assignments.set(aid, { uid, questionId: q.id, active: true });
      return { kind: "created" as const };
    }),
    revoke: vi.fn(async (_admin: string, aid: string) => {
      const a = assignments.get(aid);
      if (!a?.active) return { kind: "skipped" as const, reason: "already revoked" };
      a.active = false;
      return { kind: "created" as const };
    }),
    assignmentsOf: vi.fn(async (v: string, uid: string): Promise<AssignmentRow[]> =>
      [...assignments.entries()]
        .filter(([, a]) => a.uid === uid)
        .map(([id, a]) => ({
          id,
          questionId: a.questionId,
          active: a.active,
          assignedAtMs: 1,
          reviewState: "none" as const,
          reviewUpdatedAtMs: null,
        }))
        .filter((r) => r.id.startsWith(v)),
    ),
    changeAccount: vi.fn(async (_admin, c) => {
      const u = users.find((x) => x.uid === c.uid);
      if (!u || u.status !== c.from || u.statusRevision !== c.expectedRevision) throw new StaleAccountError();
      if (c.reviewerId && users.some((x) => x.reviewerId === c.reviewerId)) throw new DuplicateReviewerIdError();
      u.status = c.to;
      u.statusRevision++;
      if (c.reviewerId && !u.reviewerId) u.reviewerId = c.reviewerId;
    }),
    auditPage: vi.fn(async (action: string | null) => ({
      items: audit.filter((e) => !action || e.action === action),
      next: null,
    })),
  };
  return { backend, users, assignments };
}
