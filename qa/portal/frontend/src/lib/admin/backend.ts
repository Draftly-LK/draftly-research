// The administration backend interface (Phase 08). Implemented by lib/firestore/admin-repo.ts
// (Firestore) and by test fakes; pages depend only on this module, never on Firebase.
import { DataError } from "@/lib/errors";
import type {
  AccountChange,
  AdminUser,
  AssignOutcome,
  AssignmentRow,
  AuditEntry,
  CoverageRow,
  DatasetSummary,
  Page,
  PreviewItem,
  ProgressReport,
  QuestionSummary,
} from "./model";

export const PAGE_SIZE = 50;

/** Raised when an account changed between loading the page and writing (stale revision or status). */
export class StaleAccountError extends DataError {
  constructor() {
    super("stale-account");
  }
}

/** Raised when the chosen pseudonym is already in use. */
export class DuplicateReviewerIdError extends DataError {
  constructor() {
    super("duplicate-reviewer-id");
  }
}

export interface AdminBackend {
  listUsers(): Promise<AdminUser[]>;
  listDatasets(): Promise<DatasetSummary[]>;
  progress(datasetVersion: string, users: readonly AdminUser[]): Promise<ProgressReport>;
  coverage(datasetVersion: string, cursor: unknown): Promise<Page<CoverageRow>>;
  questionPage(datasetVersion: string, cursor: unknown): Promise<Page<QuestionSummary>>;
  preview(datasetVersion: string, uid: string, questionIds: readonly string[]): Promise<PreviewItem[]>;
  assign(adminUid: string, dataset: DatasetSummary, uid: string, question: QuestionSummary): Promise<AssignOutcome>;
  revoke(adminUid: string, aid: string): Promise<AssignOutcome>;
  assignmentsOf(datasetVersion: string, uid: string): Promise<AssignmentRow[]>;
  changeAccount(adminUid: string, change: AccountChange): Promise<void>;
  auditPage(action: string | null, cursor: unknown): Promise<Page<AuditEntry>>;
}
