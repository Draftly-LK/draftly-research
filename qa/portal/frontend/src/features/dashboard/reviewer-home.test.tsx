import { shortVersion } from "@/lib/format";
// F-C3: reviewer dashboard states and behaviour (P05; FR-010, FR-011, FR-016; ST-D1 to ST-D6).
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createMemoryRouter, RouterProvider } from "react-router";
import { describe, expect, it, vi } from "vitest";
import { ReviewerBackendProvider, ReviewerDataProvider } from "@/app/reviewer-data/reviewer-data-provider";
import { SessionProvider } from "@/app/session/session-provider";
import type { Profile } from "@/lib/session/session-store";
import { assignment, fakeReviewerBackend, review, V } from "@/test/fake-reviewer-data";
import { fakeSessionBackend, ready, userA } from "@/test/fake-session";
import { ReviewerHome } from "./reviewer-home";

const failing = vi.hoisted(() => new Set<string>());
vi.mock("@/lib/firestore/datasets-repo", () => ({
  questionQuery: (v: string, qid: string) => ({
    queryKey: ["question", v, qid],
    queryFn: async () => {
      if (failing.has(qid)) throw Object.assign(new Error("denied"), { code: "permission-denied" });
      return { id: qid, matter: qid.slice(0, 4), question: `What follows for ${qid}?` };
    },
    retry: false,
  }),
}));

const ids = Array.from({ length: 10 }, (_, i) => `M${String(i + 1).padStart(3, "0")}-Q01`);

async function show(
  data: ReturnType<typeof fakeReviewerBackend>,
  { path = "/review", profile = ready("active", "R01") }: { path?: string; profile?: Profile } = {},
) {
  const s = fakeSessionBackend();
  const router = createMemoryRouter(
    [
      {
        path: "/review",
        element: (
          <ReviewerDataProvider uid={userA.uid}>
            <ReviewerHome />
          </ReviewerDataProvider>
        ),
      },
      { path: "/review/:v/:q", element: <h1>Workspace</h1> },
    ],
    { initialEntries: [path] },
  );
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <SessionProvider backend={s.backend}>
        <ReviewerBackendProvider backend={data.backend}>
          <RouterProvider router={router} />
        </ReviewerBackendProvider>
      </SessionProvider>
    </QueryClientProvider>,
  );
  await act(async () => {
    await s.emitAuth(userA);
    s.profile(userA.uid, profile);
  });
  return router;
}

const rowsOf = () => within(screen.getByRole("table")).getAllByRole("row").slice(1);

describe("[F-C3] reviewer dashboard", () => {
  it("[ST-D1] shows a skeleton while the live data loads", async () => {
    await show(fakeReviewerBackend(null));
    expect(screen.getByText("Loading your assigned questions…")).toBeTruthy();
  });

  it("[ST-D2][P05-6] explains an empty queue", async () => {
    await show(fakeReviewerBackend({ assignments: [], reviews: [] }));
    expect(await screen.findByRole("heading", { name: "No questions are assigned to you yet" })).toBeTruthy();
  });

  it("[P05-1][P05-2][P05-3][FR-011] shows progress, status per row and question text", async () => {
    const reviews = [
      review(ids[0]!, "submitted"),
      review(ids[3]!, "submitted"),
      review(ids[7]!, "submitted"),
      review(ids[1]!, "draft"),
      review(ids[2]!, "draft"),
    ];
    await show(fakeReviewerBackend({ assignments: ids.map((id) => assignment(id)), reviews }));
    expect(await screen.findByText("3 / 10 submitted")).toBeTruthy();
    expect(
      screen.getByRole("img", { name: "3 of 10 submitted (30%), 2 drafts (20%), 5 not started (50%)" }),
    ).toBeTruthy();
    expect(rowsOf()).toHaveLength(10);
    const first = rowsOf()[0]!;
    // Two badges per row: the status column (from sm) and the phone badge under the question.
    expect(within(first).getAllByText("Submitted")).toHaveLength(2);
    expect(within(first).getByRole("link", { name: ids[0] }).getAttribute("href")).toBe(`/review/${V}/${ids[0]}`);
    expect(await within(first).findByText(`What follows for ${ids[0]}?`)).toBeTruthy();
    expect(within(rowsOf()[1]!).getAllByText("Draft")).toHaveLength(2);
    expect(within(rowsOf()[4]!).getAllByText("Not started")).toHaveLength(2);
    expect(screen.getByTitle(V).textContent).toBe(shortVersion(V));
  });

  it("[P05-4][FR-016] Continue resumes the last opened question", async () => {
    const profile: Profile = { ...ready("active", "R01"), lastQuestion: { datasetVersion: V, questionId: ids[2]! } };
    await show(
      fakeReviewerBackend({ assignments: ids.map((id) => assignment(id)), reviews: [review(ids[2]!, "draft")] }),
      { profile },
    );
    const card = (await screen.findByRole("heading", { name: "Continue" })).closest("section")!;
    expect(within(card).getByText(ids[2]!)).toBeTruthy();
    expect(
      within(card)
        .getByRole("link", { name: /Resume review/ })
        .getAttribute("href"),
    ).toBe(`/review/${V}/${ids[2]}`);
  });

  it("[P05-5] the status filter and search live in the URL and can be cleared", async () => {
    const user = userEvent.setup();
    const router = await show(
      fakeReviewerBackend({
        assignments: ids.map((id) => assignment(id)),
        reviews: [review(ids[1]!, "draft"), review(ids[2]!, "draft"), review(ids[0]!, "submitted")],
      }),
    );
    await screen.findByText("1 / 10 submitted");
    await user.selectOptions(screen.getByLabelText("Show"), "draft");
    expect(router.state.location.search).toBe("?status=draft");
    expect(rowsOf()).toHaveLength(2);
    await user.selectOptions(screen.getByLabelText("Show"), "all");
    await user.type(screen.getByRole("searchbox", { name: "Find a question" }), "m003");
    expect(rowsOf()).toHaveLength(1);
    await user.clear(screen.getByRole("searchbox", { name: "Find a question" }));
    await user.type(screen.getByRole("searchbox", { name: "Find a question" }), "no such question");
    expect(screen.getByRole("heading", { name: "No questions match" })).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Clear search and filter" }));
    expect(rowsOf()).toHaveLength(10);
    expect(router.state.location.search).toBe("");
  });

  it("[P05-5] a filter in the URL is applied on load", async () => {
    await show(
      fakeReviewerBackend({ assignments: ids.map((id) => assignment(id)), reviews: [review(ids[0]!, "submitted")] }),
      { path: "/review?status=submitted" },
    );
    await screen.findByText("1 / 10 submitted");
    expect(rowsOf()).toHaveLength(1);
    expect((screen.getByLabelText("Show") as HTMLSelectElement).value).toBe("submitted");
  });

  it("[FR-010][FR-040] new and revoked assignments appear and disappear without reloading", async () => {
    const data = fakeReviewerBackend({ assignments: [assignment(ids[0]!)], reviews: [] });
    await show(data);
    await screen.findByText("0 / 1 submitted");
    await act(async () => data.emitAssignments([assignment(ids[0]!), assignment(ids[1]!)]));
    expect(await screen.findByText("0 / 2 submitted")).toBeTruthy();
    await act(async () => data.emitAssignments([assignment(ids[0]!, { active: false }), assignment(ids[1]!)]));
    expect(await screen.findByText("0 / 1 submitted")).toBeTruthy();
    expect(screen.queryByRole("link", { name: ids[0] })).toBeNull();
  });

  const errors: Array<[string, string]> = [
    ["permission-denied", "We couldn't confirm your access"],
    ["unavailable", "You're offline"],
    ["resource-exhausted", "The review service has reached its daily limit"],
    ["internal", "Your assigned questions could not be loaded"],
  ];
  for (const [code, title] of errors) {
    it(`[ST-D3][ST-D4][ST-D5] ${code}: error state with reference and a retry that resubscribes`, async () => {
      const user = userEvent.setup();
      const data = fakeReviewerBackend(null);
      await show(data);
      await act(async () => data.failAssignments(code));
      expect(await screen.findByRole("heading", { name: title })).toBeTruthy();
      expect(screen.getByText(`Reference: ${code}`)).toBeTruthy();
      await user.click(screen.getByRole("button", { name: "Try again" }));
      expect(data.log.filter((l) => l.startsWith("watch-assignments"))).toHaveLength(2);
      expect(screen.getByText("Loading your assigned questions…")).toBeTruthy();
    });
  }

  it("[ST-D6] malformed records are reported, and a question that cannot be read shows its reference", async () => {
    failing.add(ids[1]!);
    const data = fakeReviewerBackend(null);
    await show(data);
    await act(async () => {
      data.emitAssignments([assignment(ids[0]!), assignment(ids[1]!)], 1);
      data.emitReviews([]);
    });
    expect(await screen.findByText(/One record could not be shown/)).toBeTruthy();
    await waitFor(() =>
      expect(screen.getByText("Question text unavailable. Reference: permission-denied")).toBeTruthy(),
    );
    failing.clear();
  });
});
