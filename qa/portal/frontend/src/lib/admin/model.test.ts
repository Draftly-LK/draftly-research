// F-U8: administration view-model helpers (Phase 08). Pure.
import { describe, expect, it, vi } from "vitest";
import {
  actionsFor,
  derivedTotals,
  describeAudit,
  personLabel,
  previewSummary,
  runSequential,
  tabCounts,
  usersIn,
  type AdminUser,
} from "./model";

const user = (uid: string, extra: Partial<AdminUser> = {}): AdminUser => ({
  uid,
  email: `${uid}@example.test`,
  displayName: null,
  status: "active",
  statusRevision: 1,
  reviewerId: null,
  createdAtMs: 1,
  adminRole: false,
  relinkedTo: null,
  ...extra,
});

describe("[F-U8][P13] reviewer lists", () => {
  const users = [
    user("p1", { status: "pending", createdAtMs: 3, displayName: "Nimal Perera" }),
    user("p2", { status: "pending", createdAtMs: 2 }),
    user("a1", { reviewerId: "R07" }),
    user("s1", { status: "suspended", reviewerId: "R02" }),
  ];

  it("filters by tab, searches email, name and reviewer ID, oldest first", () => {
    expect(usersIn(users, "pending", "").map((u) => u.uid)).toEqual(["p2", "p1"]);
    expect(usersIn(users, "pending", "nimal").map((u) => u.uid)).toEqual(["p1"]);
    expect(usersIn(users, "active", "r07").map((u) => u.uid)).toEqual(["a1"]);
    expect(usersIn(users, "active", "nobody")).toEqual([]);
  });

  it("counts each tab", () => {
    expect(tabCounts(users)).toEqual({ pending: 2, active: 1, suspended: 1 });
  });

  it("offers only the actions the rules allow: none on your own or an operator-managed admin account", () => {
    expect(actionsFor(user("x", { status: "pending" }), "me")).toEqual(["approve", "suspend"]);
    expect(actionsFor(user("x"), "me")).toEqual(["suspend"]);
    expect(actionsFor(user("x", { status: "suspended" }), "me")).toEqual(["reactivate"]);
    expect(actionsFor(user("me"), "me")).toEqual([]);
    expect(actionsFor(user("x", { adminRole: true }), "me")).toEqual([]);
    // Phase 09: an account replaced by `relink` is never changed in the portal (rules agree).
    expect(actionsFor(user("x", { status: "suspended", relinkedTo: "y" }), "me")).toEqual([]);
  });
});

describe("[F-U8][P12-2] derived totals reconcile", () => {
  it("revoked = all - active; no review = all - submitted - drafts", () => {
    expect(
      derivedTotals({ assignments: 20, activeAssignments: 19, submitted: 3, drafts: 3, pendingApprovals: 1 }),
    ).toEqual({
      revoked: 1,
      noReview: 14,
    });
  });

  it("never goes negative on inconsistent input", () => {
    expect(
      derivedTotals({ assignments: 0, activeAssignments: 1, submitted: 1, drafts: 0, pendingApprovals: 0 }),
    ).toEqual({
      revoked: 0,
      noReview: 0,
    });
  });
});

describe("[F-U8][P14-2] sequential assignment runs", () => {
  it("runs one item at a time, reports progress and summarises created, skipped and failed", async () => {
    let inFlight = 0;
    let maxInFlight = 0;
    const progress = vi.fn();
    const summary = await runSequential(
      [{ id: "Q1" }, { id: "Q2" }, { id: "Q3" }, { id: "Q4" }],
      async (item) => {
        inFlight++;
        maxInFlight = Math.max(maxInFlight, inFlight);
        await Promise.resolve();
        inFlight--;
        if (item.id === "Q2") return { kind: "skipped", reason: "already assigned" };
        if (item.id === "Q3") throw Object.assign(new Error("x"), { code: "permission-denied" });
        return { kind: "created" };
      },
      progress,
    );
    expect(maxInFlight).toBe(1);
    expect(summary).toEqual({
      created: ["Q1", "Q4"],
      skipped: [{ id: "Q2", reason: "already assigned" }],
      failed: [{ id: "Q3", code: "permission-denied" }],
    });
    expect(progress.mock.calls).toEqual([
      [1, 4],
      [2, 4],
      [3, 4],
      [4, 4],
    ]);
  });

  it("stops before the next item when asked", async () => {
    let stop = false;
    const run = vi.fn(async () => {
      stop = true;
      return { kind: "created" as const };
    });
    const summary = await runSequential([{ id: "A" }, { id: "B" }], run, undefined, () => stop);
    expect(run).toHaveBeenCalledOnce();
    expect(summary.created).toEqual(["A"]);
  });

  it("summarises a preview", () => {
    expect(
      previewSummary([
        { questionId: "a", kind: "new" },
        { questionId: "b", kind: "new" },
        { questionId: "c", kind: "unknown" },
        { questionId: "d", kind: "revoked" },
      ]),
    ).toEqual({ new: 2, assigned: 0, revoked: 1, unknown: 1 });
  });
});

describe("[F-U8][P17] audit descriptions", () => {
  const names = new Map([
    ["u1", user("u1", { reviewerId: "R01" })],
    ["adm", user("adm", { reviewerId: "A01" })],
  ]);

  it("names people by pseudonym and email, and the operator as Operator", () => {
    expect(personLabel("u1", names)).toBe("R01 · u1@example.test");
    expect(personLabel("operator", names)).toBe("Operator");
    expect(personLabel("gone-account-uid", names)).toBe("Unknown account (gone-acc)");
  });

  it("describes assignment events by question and reviewer, and account changes by status and reason", () => {
    expect(
      describeAudit(
        {
          id: "assign__v1__M001-Q01__u1",
          actor: "adm",
          action: "assign",
          target: "v1__M001-Q01__u1",
          atMs: 1,
          detail: null,
        },
        names,
      ),
    ).toEqual({
      actor: "A01 · adm@example.test",
      action: "Question assigned",
      target: "M001-Q01 for R01 · u1@example.test (dataset v1)",
      detail: "",
    });
    expect(
      describeAudit(
        {
          id: "user__u1__2",
          actor: "adm",
          action: "user",
          target: "u1",
          atMs: 1,
          detail: { from: "active", to: "suspended", reason: "Conflict of interest" },
        },
        names,
      ).detail,
    ).toBe("active → suspended. Reason: Conflict of interest");
  });
});
