// F-C1: route guards attached to the real route table (ADR-011 section 13.2; UI_UX section 2;
// ST-A1 to ST-A4; FR-003, FR-004, FR-006, FR-041). Direct URL access for every role.
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, render, screen, waitFor } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import { describe, expect, it, vi } from "vitest";
import { assignment, fakeReviewerBackend, V } from "@/test/fake-reviewer-data";
import { fakeSessionBackend, ready, userA } from "@/test/fake-session";
import type { Assignment } from "@/lib/firestore/model";
import type { Profile } from "@/lib/session/session-store";
import { safeNextPath } from "./guards";
import { ReviewerBackendProvider } from "./reviewer-data/reviewer-data-provider";
import { routes } from "./router";
import { SessionProvider } from "./session/session-provider";

vi.mock("@/lib/auth", () => ({
  signInWithGoogle: vi.fn(async () => ({ ok: true })),
  completeRedirectSignIn: vi.fn(async () => ({ ok: true })),
  redirectPending: () => false,
}));

vi.mock("@/lib/firestore/datasets-repo", () => ({
  questionQuery: (v: string, qid: string) => ({
    queryKey: ["question", v, qid],
    queryFn: async () => ({
      id: qid,
      matter: qid.slice(0, 4),
      date: "2026-04",
      session: "APRIL 2026",
      question: `Synthetic question ${qid}`,
      background: "Synthetic scenario.",
      facts: [],
      answer: {
        issue: "Synthetic issue.",
        rule: "Synthetic rule.",
        application: "Synthetic application.",
        conclusion: "Synthetic conclusion.",
      },
      claims: [],
      citations: [],
      citationIds: [],
      order: 0,
    }),
  }),
}));

const setLastQuestion = vi.hoisted(() => vi.fn(async () => undefined));
vi.mock("@/lib/firestore/reviewer-backend", () => ({ setLastQuestion }));

type Role =
  | "signed-out"
  | "missing"
  | "pending"
  | "suspended"
  | "reviewer"
  | "admin"
  | "suspended-admin"
  | "stale-admin"
  | "role-only";

async function open(path: string, role: Role, assignments: Assignment[] = []) {
  const f = fakeSessionBackend();
  const data = fakeReviewerBackend({ assignments });
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  render(
    <QueryClientProvider client={new QueryClient()}>
      <SessionProvider backend={f.backend}>
        <ReviewerBackendProvider backend={data.backend}>
          <RouterProvider router={router} />
        </ReviewerBackendProvider>
      </SessionProvider>
    </QueryClientProvider>,
  );
  await act(async () => {
    if (role === "signed-out") return f.emitAuth(null);
    await f.emitAuth(userA, role === "admin" || role === "suspended-admin" || role === "stale-admin");
    const profile: Profile =
      role === "missing"
        ? { state: "missing" }
        : role === "pending"
          ? ready("pending")
          : role === "suspended" || role === "suspended-admin"
            ? ready("suspended", "R09", true)
            : role === "role-only"
              ? ready("active", "A02", true)
              : ready("active", role === "admin" ? "A01" : "R01", role === "admin");
    f.profile(userA.uid, profile);
  });
  return { router, f, data };
}

const at = (router: ReturnType<typeof createMemoryRouter>) =>
  router.state.location.pathname + router.state.location.search;

describe("[F-C1] direct URL access by role", () => {
  const cases: Array<[Role, string, string, string]> = [
    ["signed-out", "/review", "/sign-in?next=%2Freview", "Welcome to Draftly."],
    ["signed-out", "/admin", "/sign-in?next=%2Fadmin", "Welcome to Draftly."],
    ["signed-out", "/account", "/sign-in?next=%2Faccount", "Welcome to Draftly."],
    ["signed-out", "/access", "/sign-in?next=%2Faccess", "Welcome to Draftly."],
    ["pending", "/review", "/access", "Waiting for approval"],
    ["pending", "/admin", "/access", "Waiting for approval"],
    ["pending", "/account", "/access", "Waiting for approval"],
    ["pending", "/sign-in", "/access", "Waiting for approval"],
    ["suspended", "/review", "/access", "Access paused"],
    ["suspended-admin", "/admin", "/access", "Access paused"],
    ["reviewer", "/review", "/review", "Your reviews"],
    ["reviewer", "/account", "/account", "Account"],
    ["reviewer", "/admin", "/denied", "You don't have access to this page"],
    ["reviewer", "/access", "/review", "Your reviews"],
    ["reviewer", "/sign-in", "/review", "Your reviews"],
    ["reviewer", "/sign-in?next=%2Faccount", "/account", "Account"],
    ["reviewer", "/sign-in?next=https%3A%2F%2Fevil.example", "/review", "Your reviews"],
    ["admin", "/admin", "/admin", "Administration"],
    ["admin", "/review", "/review", "Your reviews"],
    ["admin", "/sign-in", "/admin", "Administration"],
    // ADR-006 option B: the claim without adminRole (stale token after revocation) or adminRole
    // without the claim gives no admin pages.
    ["stale-admin", "/admin", "/denied", "You don't have access to this page"],
    ["stale-admin", "/sign-in", "/review", "Your reviews"],
    ["role-only", "/admin", "/denied", "You don't have access to this page"],
  ];
  for (const [role, path, expected, heading] of cases) {
    it(`${role}: ${path} -> ${expected}`, async () => {
      const { router } = await open(path, role);
      await waitFor(() => expect(at(router)).toBe(expected));
      expect(await screen.findByRole("heading", { level: 1, name: heading })).toBeTruthy();
    });
  }
});

describe("[F-C1] live changes", () => {
  it("[FR-002][ST-A2] a new account's document is created, then the account waits for approval", async () => {
    const { router, f } = await open("/review", "missing");
    expect(f.backend.createPendingProfile).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("heading", { name: "Your reviews" })).toBeNull();
    await act(async () => f.profile(userA.uid, ready("pending")));
    await waitFor(() => expect(at(router)).toBe("/access"));
    expect(await screen.findByRole("heading", { name: "Waiting for approval" })).toBeTruthy();
  });

  it("[P03-2][FR-004] approval moves a pending user on; suspension sends an active user to /access", async () => {
    const { router, f } = await open("/access", "pending");
    await screen.findByRole("heading", { name: "Waiting for approval" });
    await act(async () => f.profile(userA.uid, ready("active", "R01")));
    await waitFor(() => expect(at(router)).toBe("/review"));
    await act(async () => f.profile(userA.uid, ready("suspended", "R01")));
    await waitFor(() => expect(at(router)).toBe("/access"));
    expect(await screen.findByRole("heading", { name: "Access paused" })).toBeTruthy();
  });

  it("[ST-A4] a revoked admin claim takes effect on the next token refresh", async () => {
    const { router, f } = await open("/admin", "admin");
    await screen.findByRole("heading", { name: "Administration" });
    await act(async () => f.emitAuth(userA, false));
    await waitFor(() => expect(at(router)).toBe("/denied"));
  });

  it("[ST-A5] an ended session shows the sign-in page with an explanation", async () => {
    const { router, f } = await open("/review", "reviewer");
    await screen.findByRole("heading", { name: "Your reviews" });
    await act(async () => f.emitAuth(null));
    await waitFor(() => expect(at(router)).toBe("/sign-in?next=%2Freview"));
    expect(await screen.findByText("Your session ended. Sign in again to continue.")).toBeTruthy();
  });
});

describe("[F-C1] question routes need an active assignment (ST-A4, FR-010)", () => {
  const q = (id: string) => `/review/${V}/${id}`;

  it("[FR-010][FR-012] an assigned question opens and is remembered as the last question (FR-016)", async () => {
    const { router } = await open(q("M001-Q01"), "reviewer", [assignment("M001-Q01")]);
    expect(await screen.findByRole("heading", { level: 1, name: "Scenario" })).toBeTruthy();
    expect(screen.getAllByText("Synthetic question M001-Q01").length).toBeGreaterThan(0);
    expect(at(router)).toBe(q("M001-Q01"));
    await waitFor(() => expect(setLastQuestion).toHaveBeenCalledWith(userA.uid, V, "M001-Q01"));
  });

  for (const [name, path, assigned] of [
    ["another reviewer's question", q("M002-Q01"), [assignment("M001-Q01")]],
    ["a revoked assignment", q("M001-Q01"), [assignment("M001-Q01", { active: false })]],
    ["another dataset version", "/review/sqa1-other/M001-Q01", [assignment("M001-Q01")]],
  ] as const) {
    it(`[ST-A4] direct URL to ${name} goes to /denied`, async () => {
      const { router } = await open(path, "reviewer", [...assigned]);
      await waitFor(() => expect(at(router)).toBe("/denied"));
      expect(await screen.findByRole("heading", { name: "You don't have access to this page" })).toBeTruthy();
    });
  }

  it("[ST-A6] revoking the assignment while the question is open keeps it on screen, read-only", async () => {
    const { router, data } = await open(q("M001-Q01"), "reviewer", [assignment("M001-Q01")]);
    await screen.findByRole("heading", { level: 1, name: "Scenario" });
    await act(async () => data.emitAssignments([assignment("M001-Q01", { active: false })]));
    expect(
      await screen.findByText(/This question is no longer assigned to you. Your saved work is kept./),
    ).toBeTruthy();
    expect(at(router)).toBe(q("M001-Q01"));
    expect((screen.getByRole("button", { name: "Submit review" }) as HTMLButtonElement).disabled).toBe(true);
  });

  it("[S30] the assignment listener refused while the question is open keeps it on screen, locked", async () => {
    const { router, data } = await open(q("M001-Q01"), "reviewer", [assignment("M001-Q01")]);
    await screen.findByRole("heading", { level: 1, name: "Scenario" });
    await act(async () => data.failAssignments("permission-denied"));
    expect(await screen.findByText(/Your access to this question could not be confirmed./)).toBeTruthy();
    expect(at(router)).toBe(q("M001-Q01"));
    expect(screen.queryByRole("heading", { name: "Scenario" })).toBeNull();
    expect((screen.getByRole("button", { name: "Submit review" }) as HTMLButtonElement).disabled).toBe(true);
  });

  it("[ST-A1] signed-out users go to sign-in with the question as the return path", async () => {
    const { router } = await open(q("M001-Q01"), "signed-out");
    await waitFor(() => expect(at(router)).toBe(`/sign-in?next=${encodeURIComponent(q("M001-Q01"))}`));
  });

  it("[ST-A2] pending users cannot open a question URL", async () => {
    const { router } = await open(q("M001-Q01"), "pending", [assignment("M001-Q01")]);
    await waitFor(() => expect(at(router)).toBe("/access"));
  });
});

describe("[P02-4] return path", () => {
  it("accepts only same-origin portal paths", () => {
    expect(safeNextPath("%2Freview%2Fds%2Fq")).toBe("/review/ds/q");
    expect(safeNextPath(null)).toBe("/review");
    for (const bad of [
      "https://evil.example",
      "//evil.example",
      "%2F%2Fevil.example",
      "/\\evil",
      "javascript:alert(1)",
    ]) {
      expect(safeNextPath(bad)).toBe("/review");
    }
  });
});
