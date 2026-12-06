// F-C1: route guards (ADR-011 section 13.2; ST-A1, ST-A2, ST-A4; P02-4).
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import { createMemoryRouter, RouterProvider, useLocation } from "react-router";
import { describe, expect, it } from "vitest";
import { RequireActive, RequireAdmin, RequireSession, safeNextPath } from "./guards";
import { SessionProvider } from "./session/session-provider";
import type { AuthUser, Profile, SessionBackend } from "@/lib/session/session-store";

function backendFor(user: AuthUser | null, profile: Profile, admin = false): SessionBackend {
  return {
    onAuthChange: (cb) => {
      queueMicrotask(() => cb(user));
      return () => undefined;
    },
    adminClaim: async () => admin,
    watchProfile: (_uid, next) => {
      queueMicrotask(() => next(profile));
      return () => undefined;
    },
    signOut: async () => undefined,
    resetData: async () => undefined,
  };
}

function Where() {
  const l = useLocation();
  return <p>at {l.pathname + l.search}</p>;
}

function renderAt(path: string, backend: SessionBackend) {
  const router = createMemoryRouter(
    [
      {
        element: <RequireSession />,
        children: [
          { element: <RequireActive />, children: [{ path: "/review", element: <p>reviewer area</p> }] },
          {
            element: <RequireActive />,
            children: [{ element: <RequireAdmin />, children: [{ path: "/admin", element: <p>admin area</p> }] }],
          },
        ],
      },
      { path: "*", element: <Where /> },
    ],
    { initialEntries: [path] },
  );
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <SessionProvider backend={backend}>
        <RouterProvider router={router} />
      </SessionProvider>
    </QueryClientProvider>,
  );
}

const A = { uid: "a", email: "a@example.test" };
const active: Profile = { state: "ready", status: "active", reviewerId: "R01" };

describe("[F-C1] route guards", () => {
  it("[ST-A1][FR-003] signed-out users are sent to sign-in with the return path", async () => {
    renderAt("/review?x=1", backendFor(null, active));
    expect(await screen.findByText("at /sign-in?next=%2Freview%3Fx%3D1")).toBeTruthy();
  });

  it("[ST-A2][FR-003] pending, suspended and new accounts are sent to /access", async () => {
    for (const profile of [
      { state: "ready", status: "pending", reviewerId: null },
      { state: "ready", status: "suspended", reviewerId: "R1" },
      { state: "missing" },
    ] as Profile[]) {
      const { unmount } = renderAt("/review", backendFor(A, profile));
      expect(await screen.findByText("at /access")).toBeTruthy();
      unmount();
    }
  });

  it("[FR-010] active reviewers reach the reviewer area", async () => {
    renderAt("/review", backendFor(A, active));
    expect(await screen.findByText("reviewer area")).toBeTruthy();
  });

  it("[ST-A4][FR-041] admin routes need the admin claim and an active account", async () => {
    const { unmount } = renderAt("/admin", backendFor(A, active, false));
    expect(await screen.findByText("at /denied")).toBeTruthy();
    unmount();
    renderAt("/admin", backendFor(A, active, true));
    expect(await screen.findByText("admin area")).toBeTruthy();
  });

  it("[ST-D3] a profile read error shows an error state, not the protected page", async () => {
    renderAt("/review", backendFor(A, { state: "error", code: "permission-denied" }));
    expect(await screen.findByText("We couldn't check your access")).toBeTruthy();
    expect(screen.queryByText("reviewer area")).toBeNull();
  });

  it("[P02-4] only same-origin portal paths are accepted as the return path", () => {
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
