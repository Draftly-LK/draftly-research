// Runtime schemas for documents the client reads (ARCHITECTURE.md ADR-011 section 13.4).
// Mirrors firestore.rules and DATABASE_DESIGN.md section 3.1; rules remain the trusted check.
import { z } from "zod";

export const ACCOUNT_STATUSES = ["pending", "active", "suspended"] as const;
export type AccountStatus = (typeof ACCOUNT_STATUSES)[number];

/** Pseudonymous reviewer ID, as the rules accept it. */
export const reviewerIdSchema = z.string().regex(/^[A-Z0-9-]{1,16}$/);

/** `users/{uid}`. Timestamps are left untyped here: the Firebase SDK supplies them. */
export const userProfileSchema = z.object({
  email: z.string().min(3).max(320),
  displayName: z.string().max(200).optional(),
  status: z.enum(ACCOUNT_STATUSES),
  statusRevision: z.number().int().nonnegative(),
  reviewerId: reviewerIdSchema.optional(),
  createdAt: z.unknown(),
  lastQuestion: z.object({ datasetVersion: z.string(), questionId: z.string() }).optional(),
  /** Operator-set (Admin SDK only); with the `admin` claim it grants admin rights (ADR-006 option B). */
  adminRole: z.boolean().optional(),
  /** Operator-set by `relink` (Phase 09): the account that now holds this pseudonym. No admin change is allowed after it. */
  relinkedTo: z.string().min(1).optional(),
});
export type UserProfileDoc = z.infer<typeof userProfileSchema>;

/** Fields of a new account's own document (create rule: pending, revision 0, token email). */
export function newPendingProfile(email: string, displayName?: string | null): Omit<UserProfileDoc, "createdAt"> {
  const fields: Omit<UserProfileDoc, "createdAt"> = { email, status: "pending", statusRevision: 0 };
  const name = displayName?.trim();
  if (name) fields.displayName = name.slice(0, 200);
  return fields;
}
