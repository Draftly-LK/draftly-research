// Operator `relink` (ARCHITECTURE.md §14.2, Phase 09): a reviewer who lost their Google account
// continues under a new account with the same pseudonym. Admin SDK, emulator only until Phase 10.
//
// Preconditions (checked, never assumed):
// - the old account is suspended, holds a pseudonym and is not an operator-managed admin;
// - the new account is pending (signed in once), has no pseudonym of its own and is not an admin;
// - the registry entry reviewerIds/{pseudonym} names the old account.
//
// Step 1, one transaction: the registry entry moves to the new account, the new account gets the
// pseudonym (still pending: an admin approves it in the portal), the old account is marked
// `relinkedTo` (the rules then refuse any admin change to it, so it can never be reactivated
// beside the new one), and audit/relink__{old}__{new} is written.
// Step 2, one batch per question: each active assignment without a submitted review moves to the
// new account (new assignment plus audit/assign__, old one revoked plus audit/revoke__), and its
// draft moves with it. Submitted reviews stay under the old account and are never changed; exports
// group by pseudonym, so the work stays together.
//
// Every step is idempotent: running the command again after an interruption completes the move.
import { FieldValue, type Firestore } from "firebase-admin/firestore";
import { adminAuth } from "./accounts.ts";
import { adminDb } from "./lib/firestore.ts";
import { OperatorError } from "./lib/guard.ts";

export interface RelinkTarget {
  projectId: string;
  /** The suspended account that can no longer sign in. */
  from: { uid?: string; email?: string };
  /** The new, pending account. */
  to: { uid?: string; email?: string };
}

export interface RelinkResult {
  reviewerId: string;
  fromUid: string;
  toUid: string;
  /** False when step 1 had already been done by an earlier run. */
  linked: boolean;
  moved: string[];
  draftsMoved: number;
  /** Questions whose submitted review stays under the old account. */
  keptSubmitted: string[];
  /** Questions not moved, with the reason. */
  skipped: Array<{ questionId: string; datasetVersion: string; reason: string }>;
  auditId: string;
}

export const relinkAuditId = (fromUid: string, toUid: string) => `relink__${fromUid}__${toUid}`;
const OPERATOR = "operator";

async function resolve(projectId: string, who: { uid?: string; email?: string }, label: string): Promise<string> {
  const auth = adminAuth(projectId);
  try {
    if (who.uid) return (await auth.getUser(who.uid)).uid;
    if (who.email) return (await auth.getUserByEmail(who.email)).uid;
  } catch {
    throw new OperatorError(`The ${label} account was not found in Authentication.`, "NOT_FOUND");
  }
  throw new OperatorError(`Give --${label}-uid or --${label}-email.`, "USAGE");
}

async function link(db: Firestore, fromUid: string, toUid: string): Promise<{ reviewerId: string; linked: boolean }> {
  return db.runTransaction(async (tx) => {
    const oldRef = db.doc(`users/${fromUid}`);
    const newRef = db.doc(`users/${toUid}`);
    // One getAll, not parallel tx.get calls: concurrent first reads can start more than one
    // server transaction, leaving one open (and its locks held) until it times out.
    const [oldDoc, newDoc] = await tx.getAll(oldRef, newRef);
    if (!oldDoc || !newDoc) throw new OperatorError("The account documents could not be read.", "READ_FAILED");
    if (!oldDoc.exists) throw new OperatorError(`users/${fromUid} does not exist.`, "NOT_FOUND");
    if (!newDoc.exists) {
      throw new OperatorError(`users/${toUid} does not exist: the reviewer must sign in once with the new account first.`, "NOT_FOUND");
    }
    const reviewerId = oldDoc.get("reviewerId") as string | undefined;
    if (!reviewerId) throw new OperatorError(`The old account ${fromUid} has no reviewer ID; there is nothing to relink.`, "NO_PSEUDONYM");
    if (oldDoc.get("adminRole") === true || newDoc.get("adminRole") === true) {
      throw new OperatorError("Admin accounts are not relinked; revoke admin rights first.", "ADMIN_ACCOUNT");
    }
    const registryRef = db.doc(`reviewerIds/${reviewerId}`);
    const registry = await tx.get(registryRef);
    const holder = registry.get("uid") as string | undefined;
    const done = oldDoc.get("relinkedTo") === toUid && newDoc.get("reviewerId") === reviewerId && holder === toUid;
    if (done) return { reviewerId, linked: false };

    if (oldDoc.get("relinkedTo")) {
      throw new OperatorError(`The old account was already relinked to ${String(oldDoc.get("relinkedTo"))}.`, "ALREADY_RELINKED");
    }
    if (oldDoc.get("status") !== "suspended") {
      throw new OperatorError("Suspend the old account in the portal before relinking it.", "NOT_SUSPENDED");
    }
    if (newDoc.get("status") !== "pending") {
      throw new OperatorError("The new account must be pending (signed in once, not yet approved).", "NOT_PENDING");
    }
    if (newDoc.get("reviewerId") !== undefined || newDoc.get("relinkedTo") !== undefined) {
      throw new OperatorError("The new account already has a reviewer ID or was relinked; choose another account.", "HAS_PSEUDONYM");
    }
    if (holder !== fromUid) {
      throw new OperatorError(
        `reviewerIds/${reviewerId} does not name the old account (it names ${String(holder ?? "nobody")}); check the registry before relinking.`,
        "REGISTRY_MISMATCH",
      );
    }
    tx.set(registryRef, { uid: toUid });
    tx.update(newRef, { reviewerId });
    tx.update(oldRef, { relinkedTo: toUid });
    tx.set(db.doc(`audit/${relinkAuditId(fromUid, toUid)}`), {
      actor: OPERATOR,
      action: "relink",
      target: toUid,
      at: FieldValue.serverTimestamp(),
      detail: { from: fromUid, to: toUid },
    });
    return { reviewerId, linked: true };
  });
}

/** Move one assignment (and its draft). Returns what happened. */
async function moveOne(
  db: Firestore,
  oldAid: string,
  toUid: string,
): Promise<{ outcome: "moved" | "submitted" | "skipped"; draft: boolean; reason?: string }> {
  return db.runTransaction(async (tx) => {
    const oldRef = db.doc(`assignments/${oldAid}`);
    const oldAssignment = await tx.get(oldRef);
    const a = oldAssignment.data();
    if (!a || a.active !== true) return { outcome: "skipped", draft: false, reason: "no longer active" };
    const newAid = `${a.datasetVersion}__${a.questionId}__${toUid}`;
    const newRef = db.doc(`assignments/${newAid}`);
    const oldReviewRef = db.doc(`reviews/${oldAid}`);
    const questionRef = db.doc(`datasets/${a.datasetVersion}/questions/${a.questionId}`);
    const [existing, review, question] = await tx.getAll(newRef, oldReviewRef, questionRef);
    if (!existing || !review || !question) throw new OperatorError("The assignment documents could not be read.", "READ_FAILED");
    // Older assignments lack the question's matter and order (Phase 09): copy them in when moving.
    const placement =
      a.matter === undefined && question.exists ? { matter: question.get("matter"), order: question.get("order") } : {};
    if (review.get("state") === "submitted") return { outcome: "submitted", draft: false };
    if (existing.exists) {
      return { outcome: "skipped", draft: false, reason: "the new account already has this question (assigned or revoked)" };
    }
    tx.set(newRef, { ...a, ...placement, uid: toUid, active: true, assignedBy: OPERATOR, assignedAt: FieldValue.serverTimestamp() });
    tx.set(db.doc(`audit/assign__${newAid}`), {
      actor: OPERATOR,
      action: "assign",
      target: newAid,
      at: FieldValue.serverTimestamp(),
    });
    tx.update(oldRef, { active: false });
    tx.set(db.doc(`audit/revoke__${oldAid}`), {
      actor: OPERATOR,
      action: "revoke",
      target: oldAid,
      at: FieldValue.serverTimestamp(),
    });
    const draft = review.exists;
    if (draft) {
      // The draft moves with its assignment, unchanged apart from the owner; drafts are not audited.
      tx.set(db.doc(`reviews/${newAid}`), { ...review.data(), uid: toUid });
      tx.delete(oldReviewRef);
    }
    return { outcome: "moved", draft };
  });
}

export async function relinkReviewer(t: RelinkTarget): Promise<RelinkResult> {
  const db = adminDb(t.projectId);
  const fromUid = await resolve(t.projectId, t.from, "from");
  const toUid = await resolve(t.projectId, t.to, "to");
  if (fromUid === toUid) throw new OperatorError("The old and new accounts are the same.", "USAGE");
  const { reviewerId, linked } = await link(db, fromUid, toUid);

  const result: RelinkResult = {
    reviewerId,
    fromUid,
    toUid,
    linked,
    moved: [],
    draftsMoved: 0,
    keptSubmitted: [],
    skipped: [],
    auditId: relinkAuditId(fromUid, toUid),
  };
  const active = await db.collection("assignments").where("uid", "==", fromUid).where("active", "==", true).get();
  const failures: string[] = [];
  for (const snap of active.docs.sort((x, y) => x.id.localeCompare(y.id))) {
    const { datasetVersion, questionId } = snap.data() as { datasetVersion: string; questionId: string };
    try {
      const r = await moveOne(db, snap.id, toUid);
      if (r.outcome === "moved") {
        result.moved.push(`${datasetVersion}/${questionId}`);
        if (r.draft) result.draftsMoved += 1;
      } else if (r.outcome === "submitted") result.keptSubmitted.push(`${datasetVersion}/${questionId}`);
      else result.skipped.push({ datasetVersion, questionId, reason: r.reason ?? "skipped" });
    } catch (error) {
      failures.push(`${datasetVersion}/${questionId}: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
  if (failures.length) {
    throw new OperatorError(
      `Relink incomplete: the pseudonym ${reviewerId} now belongs to the new account, but ${failures.length} assignment(s) ` +
        `did not move (${failures.join("; ")}). Run the same command again to finish; completed moves are not repeated.`,
      "RELINK_INCOMPLETE",
    );
  }
  return result;
}
