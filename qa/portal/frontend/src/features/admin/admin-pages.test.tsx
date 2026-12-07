import { shortVersion } from "@/lib/format";
// F-C6: administration pages (Phase 08; P12 to P17) with a fake admin backend. No Firebase.
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createMemoryRouter, Outlet, RouterProvider } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AccessCleanup } from "@/app/access-cleanup";
import { AdminBackendOverride } from "@/app/admin/admin-backend-provider";
import { RequireActive, RequireAdmin } from "@/app/guards";
import { ReviewerBackendProvider, ReviewerDataProvider } from "@/app/reviewer-data/reviewer-data-provider";
import { SessionProvider } from "@/app/session/session-provider";
import { ADMIN_UID, DATASET, fakeAdminBackend } from "@/test/fake-admin-backend";
import { fakeReviewerBackend, V } from "@/test/fake-reviewer-data";
import { fakeSessionBackend, ready, userA } from "@/test/fake-session";
import { AdminLayout } from "./admin-layout";
import { AssignmentsPage } from "./assignments-page";
import { AuditPage } from "./audit-page";
import { DatasetsPage } from "./datasets-page";
import { ExportsPage } from "./exports-page";
import { OverviewPage } from "./overview-page";
import { ReviewersPage } from "./reviewers-page";

beforeEach(() => {
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: 1440 >= Number(/min-width:\s*(\d+)px/.exec(query)?.[1] ?? 0),
    media: query,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  }));
});
afterEach(() => vi.unstubAllGlobals());

async function showAdmin(path: string) {
  expect(userA.uid).toBe(ADMIN_UID);
  const admin = fakeAdminBackend();
  const session = fakeSessionBackend();
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } });
  const router = createMemoryRouter(
    [
      {
        element: (
          <ReviewerDataProvider uid={userA.uid}>
            <AccessCleanup />
            <Outlet />
          </ReviewerDataProvider>
        ),
        children: [
          {
            // The real route order: RequireActive (waits for the profile), then RequireAdmin.
            element: <RequireActive />,
            children: [
              {
                element: <RequireAdmin />,
                children: [
                  {
                    path: "admin",
                    element: <AdminLayout />,
                    children: [
                      { index: true, element: <OverviewPage /> },
                      { path: "reviewers", element: <ReviewersPage /> },
                      { path: "assignments", element: <AssignmentsPage /> },
                      { path: "datasets", element: <DatasetsPage /> },
                      { path: "audit", element: <AuditPage /> },
                      { path: "exports", element: <ExportsPage /> },
                    ],
                  },
                ],
              },
            ],
          },
          { path: "denied", element: <h1>Denied</h1> },
        ],
      },
    ],
    { initialEntries: [path] },
  );
  render(
    <QueryClientProvider client={client}>
      <SessionProvider backend={session.backend}>
        <ReviewerBackendProvider backend={fakeReviewerBackend({ assignments: [], reviews: [] }).backend}>
          <AdminBackendOverride backend={admin.backend}>
            <RouterProvider router={router} />
          </AdminBackendOverride>
        </ReviewerBackendProvider>
      </SessionProvider>
    </QueryClientProvider>,
  );
  await act(async () => {
    await session.emitAuth(userA, true);
    session.profile(userA.uid, ready("active", "A01", true));
  });
  return { admin, session, client, router, user: userEvent.setup() };
}

describe("[F-C6][P12] overview", () => {
  it("shows the counted totals, derived figures and per-reviewer rows; no research status or agent data", async () => {
    const { admin } = await showAdmin("/admin");
    expect(await screen.findByRole("heading", { level: 1, name: "Administration" })).toBeTruthy();
    const tiles = await screen.findByText("Active assignments", { selector: "dt" });
    const dl = tiles.closest("dl") as HTMLElement;
    const value = (label: string) =>
      within(dl).getByText(label, { selector: "dt" }).parentElement?.querySelector("dd")?.textContent;
    expect(value("Active assignments")).toBe("19");
    expect(value("Submitted reviews")).toBe("3");
    expect(value("Drafts")).toBe("3");
    expect(value("No review yet")).toBe("14");
    expect(value("Revoked assignments")).toBe("1");
    expect(value("Pending approvals")).toBe("1");
    const table = screen.getByRole("table", { name: "Progress by reviewer for this dataset version" });
    expect(within(table).getByRole("rowheader", { name: "R01" })).toBeTruthy();
    expect(within(table).getByRole("rowheader", { name: "R03" })).toBeTruthy();
    expect(within(table).queryByText("A01")).toBeTruthy(); // the admin's own reviewer row
    expect(document.body.textContent).not.toMatch(/agent|research status|verified pass/i);
    expect(admin.backend.coverage).not.toHaveBeenCalled();
  });

  it("loads question coverage only on request (P12-3)", async () => {
    const { admin, user } = await showAdmin("/admin");
    await user.click(await screen.findByRole("button", { name: "Load question coverage" }));
    expect(admin.backend.coverage).toHaveBeenCalledWith(V, null);
    const table = await screen.findByRole("table", { name: "Assignments and submitted reviews per question" });
    expect(within(table).getAllByRole("row")).toHaveLength(4);
  });
});

describe("[F-C6][P13] reviewers", () => {
  it("approves a pending account with the suggested next pseudonym", async () => {
    const { admin, user } = await showAdmin("/admin/reviewers");
    await user.click(await screen.findByRole("button", { name: "Approve applicant@example.test" }));
    const dialog = await screen.findByRole("dialog", { name: "Approve applicant@example.test" });
    const id = within(dialog).getByLabelText("Reviewer ID (pseudonym)") as HTMLInputElement;
    expect(id.value).toBe("R04");
    await user.click(within(dialog).getByRole("button", { name: "Approve account" }));
    await waitFor(() =>
      expect(admin.backend.changeAccount).toHaveBeenCalledWith(ADMIN_UID, {
        uid: "applicant",
        from: "pending",
        expectedRevision: 0,
        to: "active",
        reviewerId: "R04",
        reason: undefined,
      }),
    );
    expect(await screen.findByText("applicant@example.test approved as R04.")).toBeTruthy();
  });

  it("refuses a pseudonym already in use before writing", async () => {
    const { admin, user } = await showAdmin("/admin/reviewers");
    await user.click(await screen.findByRole("button", { name: "Approve applicant@example.test" }));
    const dialog = await screen.findByRole("dialog");
    const id = within(dialog).getByLabelText("Reviewer ID (pseudonym)");
    await user.clear(id);
    await user.type(id, "r01");
    await user.click(within(dialog).getByRole("button", { name: "Approve account" }));
    expect(await within(dialog).findByRole("alert")).toHaveProperty(
      "textContent",
      "That reviewer ID is already in use. Choose another one.",
    );
    expect(admin.backend.changeAccount).not.toHaveBeenCalled();
  });

  it("requires a reason to suspend, and records it", async () => {
    const { admin, user } = await showAdmin("/admin/reviewers");
    await user.click(await screen.findByRole("button", { name: /^Active/ }));
    await user.click(await screen.findByRole("button", { name: "Suspend rev-1@example.test" }));
    const dialog = await screen.findByRole("dialog");
    await user.click(within(dialog).getByRole("button", { name: "Suspend account" }));
    expect(await within(dialog).findByRole("alert")).toHaveProperty("textContent", "Give a reason for the suspension.");
    await user.type(within(dialog).getByLabelText("Reason (recorded in the audit history)"), "Conflict of interest");
    await user.click(within(dialog).getByRole("button", { name: "Suspend account" }));
    await waitFor(() =>
      expect(admin.backend.changeAccount).toHaveBeenCalledWith(
        ADMIN_UID,
        expect.objectContaining({ uid: "rev-1", to: "suspended", reason: "Conflict of interest" }),
      ),
    );
  });

  it("offers no action on the admin's own account or on operator-managed admin accounts", async () => {
    const { user } = await showAdmin("/admin/reviewers");
    await user.click(await screen.findByRole("button", { name: /^Active/ }));
    const own = (await screen.findByRole("rowheader", { name: `${ADMIN_UID}@example.test` })).closest(
      "tr",
    ) as HTMLElement;
    expect(within(own).queryByRole("button")).toBeNull();
    expect(within(own).getByText("Your account")).toBeTruthy();
    expect(screen.getByText(/Administrator rights are granted and removed by the operator/)).toBeTruthy();
  });

  it("explains a concurrent change instead of overwriting it", async () => {
    const { admin, user } = await showAdmin("/admin/reviewers");
    await user.click(await screen.findByRole("button", { name: "Approve applicant@example.test" }));
    // Another admin approves first.
    const applicant = admin.users.find((u) => u.uid === "applicant");
    if (applicant) Object.assign(applicant, { status: "active", statusRevision: 1, reviewerId: "R09" });
    const dialog = await screen.findByRole("dialog");
    await user.click(within(dialog).getByRole("button", { name: "Approve account" }));
    expect((await within(dialog).findByRole("alert")).textContent).toMatch(/changed by someone else/);
  });
});

describe("[F-C6][P14] assignments", () => {
  it("previews new, already assigned, revoked and unknown IDs, then assigns only the new ones", async () => {
    const { admin, user } = await showAdmin(`/admin/assignments?dataset=${V}&reviewer=rev-1`);
    const box = await screen.findByLabelText("Question IDs");
    await user.type(box, "M001-Q01, M002-Q01 M003-Q01 M999-Q01 M002-Q01 ../x");
    expect(screen.getByText(/1 repeated ID\(s\) ignored\. Not valid IDs: \.\.\/x\./)).toBeTruthy();
    await user.click(screen.getByRole("button", { name: /^Check 4 questions/ }));
    expect(await screen.findByText("Preview: 1 new · 1 already assigned · 1 revoked earlier · 1 unknown")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Assign 1 question" }));
    expect(await screen.findByText("1 assigned · 0 skipped · 0 failed")).toBeTruthy();
    expect(admin.backend.assign).toHaveBeenCalledTimes(1);
    expect(admin.backend.assign).toHaveBeenCalledWith(
      ADMIN_UID,
      DATASET,
      "rev-1",
      expect.objectContaining({ id: "M002-Q01" }),
    );
  });

  it("revokes after confirmation and keeps the review", async () => {
    const { admin, user } = await showAdmin(`/admin/assignments?dataset=${V}&reviewer=rev-1`);
    await user.click(await screen.findByRole("button", { name: "Revoke M001-Q01" }));
    const dialog = await screen.findByRole("dialog", { name: "Revoke M001-Q01?" });
    expect(dialog.textContent).toMatch(/is kept/);
    await user.click(within(dialog).getByRole("button", { name: "Revoke" }));
    expect(await screen.findByText("M001-Q01 revoked for R01. Their saved work is kept.")).toBeTruthy();
    expect(admin.backend.revoke).toHaveBeenCalledWith(ADMIN_UID, `${V}__M001-Q01__rev-1`);
  });

  it("lists only active, non-admin reviewers as assignment targets", async () => {
    await showAdmin(`/admin/assignments?dataset=${V}`);
    const select = (await screen.findByLabelText("Reviewer")) as HTMLSelectElement;
    expect([...select.options].map((o) => o.textContent)).toEqual(["Choose a reviewer…", "R01 · rev-1@example.test"]);
  });
});

describe("[F-C6][P15][P16][P17] exports, datasets and audit", () => {
  it("exports: explains the operator command for the chosen version and the default (submitted only)", async () => {
    await showAdmin(`/admin/exports?dataset=${V}`);
    expect(await screen.findByText(new RegExp(`--dataset ${V}`))).toBeTruthy();
    await waitFor(() => expect(screen.getByText(/By default:/).textContent).toMatch(/3 submitted reviews/));
    expect(screen.getByText(/never written/)).toBeTruthy();
  });

  it("datasets: shows provenance and counts, marked unverified", async () => {
    await showAdmin("/admin/datasets");
    expect(await screen.findByRole("heading", { name: V })).toBeTruthy();
    expect(screen.getByText("Unverified")).toBeTruthy();
    expect(screen.getByText("c".repeat(64))).toBeTruthy();
  });

  it("audit: names people by pseudonym and the operator as Operator; filters by action", async () => {
    const { admin, user } = await showAdmin("/admin/audit");
    expect(await screen.findByText("Question assigned")).toBeTruthy();
    expect(screen.getByText(`M001-Q01 for R01 · rev-1@example.test (dataset ${shortVersion(V)})`)).toBeTruthy();
    expect(screen.getByText("Operator")).toBeTruthy();
    await user.selectOptions(screen.getByLabelText("Show"), "admin-grant");
    await waitFor(() => expect(admin.backend.auditPage).toHaveBeenLastCalledWith("admin-grant", null));
  });
});

describe("[F-C6][S27][ST-A4] admin rights ending while an admin page is open", () => {
  it("adminRole cleared: the page closes and admin data leaves the cache at once", async () => {
    const { session, client, router } = await showAdmin("/admin/reviewers");
    await screen.findByRole("rowheader", { name: "applicant@example.test" });
    expect(client.getQueryData(["admin", "users"])).toBeTruthy();
    act(() => session.profile(userA.uid, ready("active", "A01", false)));
    await waitFor(() => expect(router.state.location.pathname).toBe("/denied"));
    expect(screen.queryByText("applicant@example.test")).toBeNull();
    expect(client.getQueryCache().findAll({ queryKey: ["admin"] })).toHaveLength(0);
  });
});
