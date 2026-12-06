// F-C7: restricted data leaves memory when access ends (Phase 08 security review; SECURITY.md S30).
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, render, waitFor } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { assignment, fakeReviewerBackend, V } from "@/test/fake-reviewer-data";
import { fakeSessionBackend, ready, userA } from "@/test/fake-session";
import { AccessCleanup } from "./access-cleanup";
import { ReviewerBackendProvider, ReviewerDataProvider } from "./reviewer-data/reviewer-data-provider";
import { SessionProvider } from "./session/session-provider";

async function setup() {
  const session = fakeSessionBackend();
  const data = fakeReviewerBackend({ assignments: [assignment("M001-Q01"), assignment("M002-Q01")], reviews: [] });
  const client = new QueryClient();
  render(
    <QueryClientProvider client={client}>
      <SessionProvider backend={session.backend}>
        <ReviewerBackendProvider backend={data.backend}>
          <ReviewerDataProvider uid={userA.uid}>
            <AccessCleanup />
          </ReviewerDataProvider>
        </ReviewerBackendProvider>
      </SessionProvider>
    </QueryClientProvider>,
  );
  await act(async () => {
    await session.emitAuth(userA, true);
    session.profile(userA.uid, ready("active", "R01", true));
  });
  // Data the signed-in admin loaded while working.
  act(() => {
    client.setQueryData(["question", V, "M001-Q01"], { id: "M001-Q01" });
    client.setQueryData(["question", V, "M002-Q01"], { id: "M002-Q01" });
    client.setQueryData(["section", V, "ACT1/s2"], { id: "ACT1/s2" });
    client.setQueryData(["admin", "users"], [{ uid: "x" }]);
  });
  return { session, data, client };
}

const keys = (client: QueryClient) =>
  client
    .getQueryCache()
    .findAll()
    .map((q) => q.queryKey.join("/"))
    .sort();

describe("[F-C7][S30] AccessCleanup", () => {
  it("keeps everything while the account is an active admin", async () => {
    const { client } = await setup();
    expect(keys(client)).toEqual([
      `admin/users`,
      `question/${V}/M001-Q01`,
      `question/${V}/M002-Q01`,
      `section/${V}/ACT1/s2`,
    ]);
  });

  it("a revoked assignment drops that question only", async () => {
    const { data, client } = await setup();
    act(() => data.emitAssignments([assignment("M001-Q01", { active: false }), assignment("M002-Q01")]));
    await waitFor(() => expect(client.getQueryData(["question", V, "M001-Q01"])).toBeUndefined());
    expect(client.getQueryData(["question", V, "M002-Q01"])).toBeTruthy();
    expect(client.getQueryData(["section", V, "ACT1/s2"])).toBeTruthy();
  });

  it("admin rights ending drops admin data but keeps reviewer data", async () => {
    const { session, client } = await setup();
    act(() => session.profile(userA.uid, ready("active", "R01", false)));
    await waitFor(() => expect(client.getQueryData(["admin", "users"])).toBeUndefined());
    expect(client.getQueryData(["question", V, "M002-Q01"])).toBeTruthy();
  });

  it("suspension drops every cached research document", async () => {
    const { session, client } = await setup();
    act(() => session.profile(userA.uid, ready("suspended", "R01", true)));
    await waitFor(() => expect(keys(client)).toEqual([]));
  });
});
