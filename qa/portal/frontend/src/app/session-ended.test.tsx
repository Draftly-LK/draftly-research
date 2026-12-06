// F-C8: an unexpected end of session while a review has unsaved text (UI_UX_SPECIFICATION.md ST-A5,
// Phase 09). The real route table, session store and workspace with fake backends.
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createMemoryRouter, RouterProvider } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ReviewWriterProvider } from "@/features/annotation/review-writer";
import type { ReviewWriter } from "@/features/annotation/model/review-editor";
import { assignment, fakeReviewerBackend, V } from "@/test/fake-reviewer-data";
import { fakeSessionBackend, ready, userA, userB } from "@/test/fake-session";
import { heldDrafts } from "./held-drafts";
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
      answer: { issue: "I.", rule: "R.", application: "A.", conclusion: "C." },
      claims: [],
      citations: [],
      citationIds: [],
      order: 0,
    }),
  }),
}));
vi.mock("@/lib/firestore/reviewer-backend", () => ({ setLastQuestion: vi.fn(async () => undefined) }));

const PATH = `/review/${V}/M001-Q01`;

async function editThenEndSession() {
  // The save never completes, as when the token stopped working mid-write.
  const writer: ReviewWriter = {
    save: vi.fn(() => new Promise<void>(() => undefined)),
    submit: vi.fn(() => new Promise<void>(() => undefined)),
    readServer: vi.fn(async () => null),
  };
  const f = fakeSessionBackend();
  const data = fakeReviewerBackend(() => ({ assignments: [assignment("M001-Q01")], reviews: [] }));
  const router = createMemoryRouter(routes, { initialEntries: [PATH] });
  const user = userEvent.setup();
  render(
    <QueryClientProvider client={new QueryClient()}>
      <SessionProvider backend={f.backend}>
        <ReviewerBackendProvider backend={data.backend}>
          <ReviewWriterProvider writer={writer}>
            <RouterProvider router={router} />
          </ReviewWriterProvider>
        </ReviewerBackendProvider>
      </SessionProvider>
    </QueryClientProvider>,
  );
  await act(async () => {
    await f.emitAuth(userA, false);
    f.profile(userA.uid, ready("active", "R01"));
  });
  await screen.findByRole("heading", { level: 1, name: "Scenario" });
  await user.selectOptions(screen.getByLabelText("Verdict", { exact: true }), "Unsure");
  await user.type(screen.getByLabelText("Suggestion or unresolved issue", { exact: true }), "Held across sign-in");
  // The session ends without the user signing out (token revoked or expired).
  await act(async () => f.emitAuth(null));
  await waitFor(() => expect(router.state.location.pathname).toBe("/sign-in"));
  return { f, router };
}

beforeEach(() => heldDrafts.keepOnly(null));

describe("[F-C8][ST-A5][FR-006] session ended while editing", () => {
  it("keeps the unsaved text in memory and gives it back after the same account signs in again", async () => {
    const { f, router } = await editThenEndSession();
    expect(await screen.findByText(/Your unsaved review changes are kept in this tab/)).toBeTruthy();
    expect(screen.queryByText("Synthetic question M001-Q01")).toBeNull();
    expect(heldDrafts.count()).toBe(1);
    await act(async () => {
      await f.emitAuth(userA, false);
      f.profile(userA.uid, ready("active", "R01"));
    });
    await waitFor(() => expect(router.state.location.pathname).toBe(PATH));
    await screen.findByRole("heading", { level: 1, name: "Scenario" });
    await waitFor(() =>
      expect(
        (screen.getByLabelText("Suggestion or unresolved issue", { exact: true }) as HTMLTextAreaElement).value,
      ).toBe("Held across sign-in"),
    );
    expect((screen.getByLabelText("Verdict", { exact: true }) as HTMLSelectElement).value).toBe("Unsure");
    expect(heldDrafts.count()).toBe(0);
  });

  it("another account signing in discards the held text; nothing of the first account is shown", async () => {
    const { f } = await editThenEndSession();
    await act(async () => {
      await f.emitAuth(userB, false);
      f.profile(userB.uid, ready("active", "R02"));
    });
    expect(heldDrafts.count()).toBe(0);
    expect(screen.queryByDisplayValue("Held across sign-in")).toBeNull();
  });
});
