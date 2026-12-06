// Administration view models and pure helpers (Phase 08; UI_UX_SPECIFICATION.md P12 to P17).
// No Firebase import: the Firestore adapter (lib/firestore/admin-repo.ts) produces these types,
// and component tests use a fake backend that produces them too.
import { parseAssignmentId, type AuditAction, type AuditDetail, type DatasetCounts } from "@draftly-portal/contract";
import type { AccountStatus } from "@/lib/session/session-store";

export interface AdminUser {
  uid: string;
  email: string;
  displayName: string | null;
  status: AccountStatus;
  statusRevision: number;
  reviewerId: string | null;
  createdAtMs: number | null;
  /** Operator-managed admin account: the portal never changes its status (rules and UI). */
  adminRole: boolean;
  /** Set by the operator `relink` command: this old account was replaced; the portal never changes it. */
  relinkedTo: string | null;
}

export interface DatasetSummary {
  datasetVersion: string;
  state: "staged" | "active" | "retired";
  status: "unverified";
  guidelineVersion: string;
  corpusFingerprint: string;
  draftVersion: string;
  contentHash: string;
  corpusSource: string;
  sourceCommit: string | null;
  documentCount: number | null;
  counts: DatasetCounts;
  stagedAtMs: number | null;
  activatedAtMs: number | null;
}

/** Totals for one dataset version, from count() aggregation queries (P12-1). */
export interface ProgressTotals {
  assignments: number;
  activeAssignments: number;
  submitted: number;
  drafts: number;
  pendingApprovals: number;
}

export interface ReviewerProgress {
  uid: string;
  reviewerId: string | null;
  status: AccountStatus;
  activeAssignments: number;
  submitted: number;
  drafts: number;
  lastActivityMs: number | null;
}

export interface ProgressReport {
  datasetVersion: string;
  totals: ProgressTotals;
  reviewers: ReviewerProgress[];
  refreshedAtMs: number;
}

/** Figures derived from the totals. Every review belongs to exactly one assignment (same ID). */
export function derivedTotals(t: ProgressTotals): { revoked: number; noReview: number } {
  return {
    revoked: Math.max(0, t.assignments - t.activeAssignments),
    noReview: Math.max(0, t.assignments - t.submitted - t.drafts),
  };
}

export interface QuestionSummary {
  id: string;
  matter: string;
  order: number;
  citationIds: string[];
}

export interface CoverageRow extends QuestionSummary {
  activeAssignments: number;
  submitted: number;
}

export interface Page<T> {
  items: T[];
  /** Opaque cursor for the next page; null on the last page. */
  next: unknown;
}

// ---------- reviewers (P13) ----------

export type ReviewerTab = AccountStatus;

export function usersIn(users: readonly AdminUser[], tab: ReviewerTab, search: string): AdminUser[] {
  const q = search.trim().toLowerCase();
  return users
    .filter((u) => u.status === tab)
    .filter(
      (u) =>
        !q ||
        u.email.toLowerCase().includes(q) ||
        (u.displayName ?? "").toLowerCase().includes(q) ||
        (u.reviewerId ?? "").toLowerCase().includes(q),
    )
    .sort((a, b) => (a.createdAtMs ?? 0) - (b.createdAtMs ?? 0) || a.email.localeCompare(b.email));
}

export function tabCounts(users: readonly AdminUser[]): Record<ReviewerTab, number> {
  const counts: Record<ReviewerTab, number> = { pending: 0, active: 0, suspended: 0 };
  for (const u of users) counts[u.status]++;
  return counts;
}

export type AccountAction = "approve" | "suspend" | "reactivate";

/** Which actions an admin may take on an account (mirrors adminUpdateOk in the rules). */
export function actionsFor(user: AdminUser, selfUid: string): AccountAction[] {
  if (user.uid === selfUid || user.adminRole || user.relinkedTo) return [];
  if (user.status === "pending") return ["approve", "suspend"];
  if (user.status === "active") return ["suspend"];
  return ["reactivate"];
}

export interface AccountChange {
  uid: string;
  /** Status the admin saw; the write is refused if the account changed meanwhile. */
  from: AccountStatus;
  expectedRevision: number;
  to: "active" | "suspended";
  /** Only when the account has no pseudonym yet (approval). */
  reviewerId?: string;
  reason?: string;
}

// ---------- assignments (P14) ----------

export type PreviewKind = "new" | "assigned" | "revoked" | "unknown";

export interface PreviewItem {
  questionId: string;
  kind: PreviewKind;
  question?: QuestionSummary;
}

export function previewSummary(items: readonly PreviewItem[]): Record<PreviewKind, number> {
  const s: Record<PreviewKind, number> = { new: 0, assigned: 0, revoked: 0, unknown: 0 };
  for (const i of items) s[i.kind]++;
  return s;
}

export type AssignOutcome =
  { kind: "created" } | { kind: "skipped"; reason: string } | { kind: "failed"; code: string };

export interface RunSummary {
  created: string[];
  skipped: Array<{ id: string; reason: string }>;
  failed: Array<{ id: string; code: string }>;
}

/**
 * Run one write per item, one after another (F7: each assignment is its own batch, because its
 * rule checks use several lookups). A failure never stops the run; the summary lists each item.
 */
export async function runSequential<T extends { id: string }>(
  items: readonly T[],
  run: (item: T) => Promise<AssignOutcome>,
  onProgress?: (done: number, total: number) => void,
  shouldStop?: () => boolean,
): Promise<RunSummary> {
  const summary: RunSummary = { created: [], skipped: [], failed: [] };
  let done = 0;
  for (const item of items) {
    if (shouldStop?.()) break;
    let outcome: AssignOutcome;
    try {
      outcome = await run(item);
    } catch (error) {
      outcome = {
        kind: "failed",
        code: typeof error === "object" && error && "code" in error ? String(error.code) : "unknown",
      };
    }
    if (outcome.kind === "created") summary.created.push(item.id);
    else if (outcome.kind === "skipped") summary.skipped.push({ id: item.id, reason: outcome.reason });
    else summary.failed.push({ id: item.id, code: outcome.code });
    onProgress?.(++done, items.length);
  }
  return summary;
}

export interface AssignmentRow {
  id: string;
  questionId: string;
  active: boolean;
  assignedAtMs: number | null;
  reviewState: "none" | "draft" | "submitted";
  reviewUpdatedAtMs: number | null;
}

// ---------- audit (P17) ----------

export interface AuditEntry {
  id: string;
  actor: string;
  action: AuditAction;
  target: string;
  atMs: number | null;
  detail: AuditDetail | null;
}

export const AUDIT_ACTION_LABELS: Record<AuditAction, string> = {
  submit: "Review submitted",
  assign: "Question assigned",
  revoke: "Assignment revoked",
  user: "Account changed",
  "admin-grant": "Admin rights granted (operator)",
  "admin-revoke": "Admin rights revoked (operator)",
  relink: "Account relinked (operator)",
};

/** A person as the admin pages show them: pseudonym first, then email; never a bare UID if avoidable. */
export function personLabel(uid: string, users: ReadonlyMap<string, AdminUser>): string {
  if (uid === "operator") return "Operator";
  const u = users.get(uid);
  if (!u) return `Unknown account (${uid.slice(0, 8)})`;
  return u.reviewerId ? `${u.reviewerId} · ${u.email}` : u.email;
}

export function describeAudit(
  e: AuditEntry,
  users: ReadonlyMap<string, AdminUser>,
): { actor: string; action: string; target: string; detail: string } {
  let target = e.target;
  if (e.action === "submit" || e.action === "assign" || e.action === "revoke") {
    const parts = parseAssignmentId(e.target);
    if (parts) target = `${parts.questionId} for ${personLabel(parts.uid, users)} (dataset ${parts.datasetVersion})`;
  } else {
    target = personLabel(e.target, users);
  }
  let detail = "";
  if (e.action === "relink" && e.detail) {
    detail = `${personLabel(e.detail.from, users)} → ${personLabel(e.detail.to, users)}`;
  } else if (e.detail) {
    detail = `${e.detail.from} → ${e.detail.to}`;
    if (e.detail.reason) detail += `. Reason: ${e.detail.reason}`;
  }
  return { actor: personLabel(e.actor, users), action: AUDIT_ACTION_LABELS[e.action], target, detail };
}

/** Short form of a dataset version for tight layouts (full value stays available as a title). */
export function shortVersion(v: string): string {
  return v.length > 24 ? `${v.slice(0, 12)}…${v.slice(-6)}` : v;
}
