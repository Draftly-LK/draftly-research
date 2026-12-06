// UI enhancement: the landing page shares the sign-in panel, but a plain visit to "/" must not
// call getRedirectResult (it loads Google's auth iframe). The sign-in page always completes it.
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, render, screen } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { SessionProvider } from "@/app/session/session-provider";
import { completeRedirectSignIn } from "@/lib/auth";
import { fakeSessionBackend } from "@/test/fake-session";
import { LandingPage, SignInPage } from "./sign-in-page";

const pending = vi.hoisted(() => ({ value: false }));
vi.mock("@/lib/auth", () => ({
  signInWithGoogle: vi.fn(async () => ({ ok: true })),
  completeRedirectSignIn: vi.fn(async () => ({ ok: true })),
  redirectPending: () => pending.value,
}));

async function show(path: string) {
  const f = fakeSessionBackend();
  const router = createMemoryRouter(
    [
      { path: "/", element: <LandingPage /> },
      { path: "/sign-in", element: <SignInPage /> },
    ],
    { initialEntries: [path] },
  );
  render(
    <QueryClientProvider client={new QueryClient()}>
      <SessionProvider backend={f.backend}>
        <RouterProvider router={router} />
      </SessionProvider>
    </QueryClientProvider>,
  );
  await act(async () => f.emitAuth(null));
  await screen.findByRole("heading", { level: 1, name: "Welcome to Draftly." });
}

beforeEach(() => {
  pending.value = false;
  vi.mocked(completeRedirectSignIn).mockClear();
});

describe("[UI-NAV] sign-in panel redirect completion", () => {
  it("[UI-NAV-9] a plain visit to the landing page does not complete a redirect", async () => {
    await show("/");
    expect(completeRedirectSignIn).not.toHaveBeenCalled();
  });

  it("[UI-NAV-10] the landing page completes a redirect this tab started", async () => {
    pending.value = true;
    await show("/");
    expect(completeRedirectSignIn).toHaveBeenCalledTimes(1);
  });

  it("[UI-NAV-11] the sign-in page always completes a pending redirect (Phase 05 behaviour)", async () => {
    await show("/sign-in");
    expect(completeRedirectSignIn).toHaveBeenCalledTimes(1);
  });
});
