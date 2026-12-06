// Administration contract (Phase 08; UI_UX_SPECIFICATION.md P12 to P17; DATABASE_DESIGN.md 3.1, 3.7, 3.8).
// Pure: document schemas, deterministic identifiers and small helpers shared by the client, the
// operator scripts and the tests. Firestore rules remain the trusted check.
import { z } from "zod";
import { idSchema } from "./dataset.ts";
import { reviewerIdSchema } from "./schemas.ts";

// ---------- audit events (append-only, DATABASE_DESIGN.md 3.7) ----------

/** Actions written by clients (rules-checked) and by the operator scripts (Admin SDK). */
/** `relink` (Phase 09): an operator moved a pseudonym to a reviewer's new account (detail: from and to UIDs). */
export const AUDIT_ACTIONS = ["submit", "assign", "revoke", "user", "admin-grant", "admin-revoke", "relink"] as const;
export type AuditAction = (typeof AUDIT_ACTIONS)[number];

/** Longest suspension reason the rules accept. */
export const REASON_MAX = 500;

export const auditDetailSchema = z.strictObject({
  from: z.string(),
  to: z.string(),
  reason: z.string().max(REASON_MAX).optional(),
});
export type AuditDetail = z.infer<typeof auditDetailSchema>;

/** `audit/{eventId}`. `at` is a server timestamp supplied by the SDK. */
export const auditDocSchema = z.strictObject({
  actor: z.string().min(1),
  action: z.enum(AUDIT_ACTIONS),
  target: z.string().min(1),
  at: z.unknown(),
  detail: auditDetailSchema.optional(),
});
export type AuditDoc = z.infer<typeof auditDocSchema>;

export const auditIds = {
  submit: (aid: string) => `submit__${aid}`,
  assign: (aid: string) => `assign__${aid}`,
  revoke: (aid: string) => `revoke__${aid}`,
  user: (uid: string, statusRevision: number) => `user__${uid}__${statusRevision}`,
};

/** `reviewerIds/{reviewerId}`: claims a pseudonym for one account (unique by document ID). */
export const reviewerIdClaimSchema = z.strictObject({ uid: z.string().min(1) });
export const reviewerIdPath = (reviewerId: string) => `reviewerIds/${reviewerId}`;

/**
 * The parts of an assignment ID `{v}__{questionId}__{uid}`. Dataset versions and question IDs
 * never contain "__" (see datasetVersionId and the question ID pattern), so the first two
 * separators are unambiguous. Null when the ID does not have that shape.
 */
export function parseAssignmentId(aid: string): { datasetVersion: string; questionId: string; uid: string } | null {
  const parts = aid.split("__");
  if (parts.length < 3) return null;
  const [datasetVersion, questionId, ...rest] = parts as [string, string, ...string[]];
  const uid = rest.join("__");
  if (!datasetVersion || !questionId || !uid) return null;
  return { datasetVersion, questionId, uid };
}

// ---------- reviewer pseudonyms ----------

/**
 * The next free pseudonym "R01", "R02" and so on: one more than the highest R-number in use,
 * never reusing a gap (a retired pseudonym may still appear in earlier exports).
 */
export function suggestReviewerId(existing: Iterable<string>): string {
  let max = 0;
  for (const id of existing) {
    const m = /^R(\d{1,15})$/.exec(id);
    if (m) max = Math.max(max, Number(m[1]));
  }
  return `R${String(max + 1).padStart(2, "0")}`;
}

/** A reviewer ID as typed by an admin: trimmed and upper-cased, then checked against the rules' pattern. */
export function normaliseReviewerId(raw: string): { ok: true; id: string } | { ok: false; problem: string } {
  const id = raw.trim().toUpperCase();
  if (!id) return { ok: false, problem: "Enter a reviewer ID." };
  if (!reviewerIdSchema.safeParse(id).success) {
    return { ok: false, problem: "Use 1 to 16 capital letters, digits or hyphens, for example R08." };
  }
  return { ok: true, id };
}

// ---------- assignment input ----------

export interface ParsedQuestionIds {
  /** Valid IDs, de-duplicated, in the order first given. */
  ids: string[];
  /** Tokens that are not valid question IDs. */
  invalid: string[];
  /** Number of repeated IDs that were dropped. */
  duplicates: number;
}

/** Split pasted text (commas, spaces, semicolons or new lines) into question IDs. */
export function parseQuestionIds(text: string): ParsedQuestionIds {
  const ids: string[] = [];
  const invalid: string[] = [];
  const seen = new Set<string>();
  let duplicates = 0;
  for (const token of text.split(/[\s,;]+/u)) {
    if (!token) continue;
    if (!idSchema.safeParse(token).success) {
      if (!invalid.includes(token)) invalid.push(token);
      continue;
    }
    if (seen.has(token)) {
      duplicates++;
      continue;
    }
    seen.add(token);
    ids.push(token);
  }
  return { ids, invalid, duplicates };
}

/** Largest number of questions one assignment run accepts (one batch each, sequential). */
export const MAX_ASSIGN_BATCH = 144;
