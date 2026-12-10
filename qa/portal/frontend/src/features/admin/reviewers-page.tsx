// P13 Reviewers `/admin/reviewers` (FR-003, FR-004, FR-046; P13-1 to P13-4; F6).
// Approve (with a unique pseudonym), suspend (with a reason) and reactivate. Each change is one
// batch with its audit event; the rules refuse changes to the admin's own account and to
// operator-managed admin accounts, and admin rights are never granted here (P13-3).
import { normaliseReviewerId, REASON_MAX, suggestReviewerId } from "@draftly-portal/contract";
import { useQueryClient } from "@tanstack/react-query";
import { CircleCheck, Clock, Lock, ShieldCheck, Users } from "lucide-react";
import { useId, useState } from "react";
import { useAdminBackend } from "@/app/admin/admin-backend-provider";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { SearchInput } from "@/components/ui/search-input";
import { StatusBadge } from "@/components/ui/status-badge";
import { DuplicateReviewerIdError, StaleAccountError } from "@/lib/admin/backend";
import {
  actionsFor,
  tabCounts,
  usersIn,
  type AccountAction,
  type AdminUser,
  type ReviewerTab,
} from "@/lib/admin/model";
import { errorCode } from "@/lib/errors";
import { formatServerTime } from "@/lib/format";
import {
  DataTable,
  failureHint,
  PageHeader,
  QueryProblem,
  RefreshButton,
  rowClass,
  TableSkeleton,
  td,
  th,
  useAdminUid,
  useUsers,
} from "./common";

const TABS: Array<[ReviewerTab, string]> = [
  ["pending", "Pending"],
  ["active", "Active"],
  ["suspended", "Suspended"],
];

const STATUS_BADGE = {
  pending: { icon: Clock, tone: "warning", label: "Pending" },
  active: { icon: CircleCheck, tone: "success", label: "Active" },
  suspended: { icon: Lock, tone: "danger", label: "Suspended" },
} as const;

export function ReviewersPage() {
  const users = useUsers();
  const me = useAdminUid();
  const [tab, setTab] = useState<ReviewerTab>("pending");
  const [search, setSearch] = useState("");
  const [acting, setActing] = useState<{ user: AdminUser; action: AccountAction } | null>(null);
  const [message, setMessage] = useState("");

  const header = (
    <PageHeader
      title="Reviewers"
      actions={
        <RefreshButton
          busy={users.isFetching}
          updatedAtMs={users.dataUpdatedAt || null}
          onClick={() => void users.refetch()}
        />
      }
    >
      Approve new accounts, suspend and reactivate reviewers. Administrator rights are granted and removed by the
      operator, never on this page; administrator accounts can only be changed by the operator.
    </PageHeader>
  );
  if (users.isPending) {
    return (
      <div className="flex flex-col gap-6">
        {header}
        <TableSkeleton label="Loading accounts…" />
      </div>
    );
  }
  if (users.isError) {
    return (
      <div className="flex flex-col gap-6">
        {header}
        <QueryProblem title="Accounts could not be loaded" error={users.error} onRetry={() => void users.refetch()} />
      </div>
    );
  }

  const counts = tabCounts(users.data);
  const rows = usersIn(users.data, tab, search);
  return (
    <div className="flex flex-col gap-6">
      {header}
      <div className="flex flex-wrap items-end gap-4">
        <div role="group" aria-label="Account status" className="flex flex-wrap gap-2">
          {TABS.map(([t, label]) => (
            <Button key={t} size="sm" aria-pressed={tab === t} onClick={() => setTab(t)}>
              {label} ({counts[t]})
            </Button>
          ))}
        </div>
        <SearchInput
          label="Search by email, name or reviewer ID"
          className="w-full max-w-sm"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>
      <p role="status" className="text-sm text-ink">
        {message}
      </p>
      {rows.length === 0 ? (
        <EmptyState icon={Users} title={search ? "No matching accounts" : `No ${tab} accounts`} headingLevel={2}>
          {tab === "pending"
            ? "New accounts appear here after their first sign-in with Google."
            : search
              ? "Try another search."
              : null}
        </EmptyState>
      ) : (
        <DataTable
          caption={`${tab} accounts`}
          head={
            <>
              <th scope="col" className={th}>
                Email
              </th>
              <th scope="col" className={th}>
                Name
              </th>
              <th scope="col" className={th}>
                Reviewer ID
              </th>
              <th scope="col" className={th}>
                Status
              </th>
              <th scope="col" className={th}>
                Created
              </th>
              <th scope="col" className={th}>
                <span className="sr-only">Actions</span>
              </th>
            </>
          }
        >
          {rows.map((u) => {
            const badge = STATUS_BADGE[u.status];
            const actions = actionsFor(u, me);
            return (
              <tr key={u.uid} className={rowClass}>
                <th scope="row" className={`${td} min-w-44 font-medium [overflow-wrap:anywhere]`}>
                  {u.email}
                </th>
                <td className={td}>{u.displayName ?? "—"}</td>
                <td className={`${td} tabular-nums`}>{u.reviewerId ?? "—"}</td>
                <td className={td}>
                  <span className="flex flex-wrap justify-center gap-1">
                    <StatusBadge icon={badge.icon} tone={badge.tone}>
                      {badge.label}
                    </StatusBadge>
                    {u.adminRole ? (
                      <StatusBadge icon={ShieldCheck} tone="info">
                        Administrator
                      </StatusBadge>
                    ) : null}
                  </span>
                </td>
                <td className={`${td} whitespace-nowrap text-muted-ink tabular-nums`}>
                  {formatServerTime(u.createdAtMs)}
                </td>
                <td className={`${td} whitespace-nowrap`}>
                  {actions.length === 0 ? (
                    <span className="text-sm text-muted-ink">
                      {u.uid === me
                        ? "Your account"
                        : u.relinkedTo
                          ? `Replaced by ${users.data.find((x) => x.uid === u.relinkedTo)?.email ?? "a new account"}`
                          : "Managed by the operator"}
                    </span>
                  ) : (
                    <span className="flex justify-center gap-2">
                      {actions.map((a) => (
                        <Button
                          key={a}
                          size="sm"
                          variant={a === "suspend" ? "ghost" : "secondary"}
                          aria-label={`${ACTION_LABEL[a]} ${u.email}`}
                          onClick={() => {
                            setMessage("");
                            setActing({ user: u, action: a });
                          }}
                        >
                          {ACTION_LABEL[a]}
                        </Button>
                      ))}
                    </span>
                  )}
                </td>
              </tr>
            );
          })}
        </DataTable>
      )}
      {acting ? (
        <ChangeDialog
          key={`${acting.user.uid}-${acting.action}`}
          user={acting.user}
          action={acting.action}
          users={users.data}
          onClose={() => setActing(null)}
          onDone={(text) => {
            setActing(null);
            setMessage(text);
          }}
        />
      ) : null}
    </div>
  );
}

const ACTION_LABEL: Record<AccountAction, string> = {
  approve: "Approve",
  suspend: "Suspend",
  reactivate: "Reactivate",
};

function problemText(error: unknown): string {
  if (error instanceof StaleAccountError) {
    return "This account was changed by someone else meanwhile. The list has been reloaded; check it and try again.";
  }
  if (error instanceof DuplicateReviewerIdError) return "That reviewer ID is already in use. Choose another one.";
  const code = errorCode(error);
  if (code === "permission-denied") {
    return "The change was refused. Your administrator access may have been removed, or the account changed. Reference: permission-denied";
  }
  return `The change could not be saved. ${failureHint(code)} Reference: ${code}`;
}

function ChangeDialog({
  user,
  action,
  users,
  onClose,
  onDone,
}: {
  user: AdminUser;
  action: AccountAction;
  users: readonly AdminUser[];
  onClose: () => void;
  onDone: (message: string) => void;
}) {
  const backend = useAdminBackend();
  const client = useQueryClient();
  const me = useAdminUid();
  const idField = useId();
  const reasonField = useId();
  const needsId = action === "approve" && user.reviewerId === null;
  const [reviewerId, setReviewerId] = useState(() =>
    needsId ? suggestReviewerId(users.map((u) => u.reviewerId ?? "").filter(Boolean)) : "",
  );
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");

  const submit = async () => {
    setProblem("");
    let id: string | undefined;
    if (needsId) {
      const n = normaliseReviewerId(reviewerId);
      if (!n.ok) return setProblem(n.problem);
      if (users.some((u) => u.reviewerId === n.id))
        return setProblem("That reviewer ID is already in use. Choose another one.");
      id = n.id;
    }
    if (action === "suspend" && !reason.trim()) return setProblem("Give a reason for the suspension.");
    setBusy(true);
    try {
      await backend.changeAccount(me, {
        uid: user.uid,
        from: user.status,
        expectedRevision: user.statusRevision,
        to: action === "suspend" ? "suspended" : "active",
        reviewerId: id,
        reason: action === "suspend" ? reason : undefined,
      });
      await client.invalidateQueries({ queryKey: ["admin"] });
      onDone(
        action === "approve"
          ? `${user.email} approved as ${id ?? user.reviewerId ?? "reviewer"}.`
          : action === "suspend"
            ? `${user.email} suspended. Their open pages became read-only.`
            : `${user.email} reactivated.`,
      );
    } catch (error) {
      if (error instanceof StaleAccountError) void client.invalidateQueries({ queryKey: ["admin", "users"] });
      setProblem(problemText(error));
      setBusy(false);
    }
  };

  const title = `${ACTION_LABEL[action]} ${user.email}`;
  return (
    <Dialog
      open
      onClose={onClose}
      title={title}
      footer={
        <>
          <Button data-initial-focus onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button
            variant={action === "suspend" ? "destructive" : "primary"}
            loading={busy}
            onClick={() => void submit()}
          >
            {action === "approve" ? "Approve account" : action === "suspend" ? "Suspend account" : "Reactivate account"}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4 text-sm text-ink">
        {action === "approve" ? (
          <p>The account becomes an active reviewer. Questions are assigned separately, on the Assignments page.</p>
        ) : action === "suspend" ? (
          <p>
            The reviewer loses access on their next request. Any open review becomes read-only, and nothing more can be
            saved or submitted. Their saved drafts and submissions are kept.
          </p>
        ) : (
          <p>The reviewer regains access to the questions still assigned to them.</p>
        )}
        {needsId ? (
          <div className="flex flex-col gap-1">
            <label htmlFor={idField} className="font-medium">
              Reviewer ID (pseudonym)
            </label>
            <input
              id={idField}
              value={reviewerId}
              onChange={(e) => setReviewerId(e.target.value)}
              maxLength={16}
              autoComplete="off"
              aria-describedby={`${idField}-hint`}
              className="min-h-10 w-40 rounded-control border border-border-control bg-surface px-3 text-sm uppercase"
            />
            <p id={`${idField}-hint`} className="text-xs text-muted-ink">
              Used instead of the name in every research export. It cannot be changed later.
            </p>
          </div>
        ) : null}
        {action === "suspend" ? (
          <div className="flex flex-col gap-1">
            <label htmlFor={reasonField} className="font-medium">
              Reason (recorded in the audit history)
            </label>
            <textarea
              id={reasonField}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              maxLength={REASON_MAX}
              rows={3}
              className="w-full rounded-control border border-border-control bg-surface p-2 text-sm"
            />
            <p className="text-xs text-muted-ink">
              Avoid personal details; administrators can read this. {reason.length}/{REASON_MAX}
            </p>
          </div>
        ) : null}
        {problem ? (
          <p role="alert" className="text-red">
            {problem}
          </p>
        ) : null}
      </div>
    </Dialog>
  );
}
