// F-C4: sign-out and account switching clear live reviewer data and cached research data
// (FR-005; ADR-011 section 13.5; Phase 06 requirement 19). Real route table, fake backends.
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, render, screen, waitFor } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import { describe, expect, it, vi } from "vitest";
import { assignment, fakeReviewerBackend, V } from "@/test/fake-reviewer-data";
import { fakeSessionBackend, ready, userA, userB } from "@/test/fake-session";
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
    queryFn: async () => ({ id: qid, matter: qid.slice(0, 4), question: `Private question text ${qid}` }),
  }),
}));

async function setup() {
  const session = fakeSessionBackend();
  const data = fakeReviewerBackend((uid) => ({
    assignments: [assignment(uid === userA.uid ? "M001-Q01" : "M002-Q01", { id: `${V}__x__${uid}` })],
    reviews: [],
  }));
  const queryClient = new QueryClient();
  const router = createMemoryRouter(routes, { initialEntries: ["/review"] });
  render(
    <QueryClientProvider client={queryClient}>
      <SessionProvider backend={session.backend}>
        <ReviewerBackendProvider backend={data.backend}>
          <RouterProvider router={router} />
        </ReviewerBackendProvider>
      </SessionProvider>
    </QueryClientProvider>,
  );
  await act(async () => {
    await session.emitAuth(userA);
    session.profile(userA.uid, ready("active", "R01"));
  });
  await screen.findByText("Private question text M001-Q01");
  return { session, data, queryClient, router };
}

describe("[F-C4][FR-005] data cleanup", () => {
  it("account switch: A's listeners close, the cache is cleared and B sees only B's queue", async () => {
    const { session, data, queryClient } = await setup();
    expect(queryClient.getQueryData(["question", V, "M001-Q01"])).toBeTruthy();
    await act(async () => {
      await session.emitAuth(userB);
      session.profile(userB.uid, { ...ready("active", "R02"), email: "b@example.test" });
    });
    expect(await screen.findByText("Private question text M002-Q01")).toBeTruthy();
    expect(screen.queryByText("Private question text M001-Q01")).toBeNull();
    expect(queryClient.getQueryData(["question", V, "M001-Q01"])).toBeUndefined();
    expect(data.log).toEqual(
      expect.arrayContaining(["close-assignments:user-a", "close-reviews:user-a", "watch-assignments:user-b"]),
    );
    expect(data.open).toBe(2);
    expect(session.calls).toContain("resetData");
  });

  it("an ended session closes every reviewer listener and empties the research cache", async () => {
    const { session, data, queryClient, router } = await setup();
    await act(async () => session.emitAuth(null));
    await waitFor(() => expect(router.state.location.pathname).toBe("/sign-in"));
    expect(data.open).toBe(0);
    expect(queryClient.getQueryCache().getAll()).toHaveLength(0);
    expect(screen.queryByText(/Private question text/)).toBeNull();
  });
});
