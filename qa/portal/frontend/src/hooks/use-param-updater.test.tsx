// F-U11: URL parameter updates made before the next render are all kept (CI failure on F-E18).
import { act, renderHook } from "@testing-library/react";
import type { ReactNode } from "react";
import { createMemoryRouter, RouterProvider } from "react-router";
import { describe, expect, it } from "vitest";
import { useParamUpdater } from "./use-param-updater";

describe("[F-U11][P05-5] useParamUpdater", () => {
  it("keeps both changes when a filter change and a search are made before React renders", () => {
    let router!: ReturnType<typeof createMemoryRouter>;
    const wrapper = ({ children }: { children: ReactNode }) => {
      router = createMemoryRouter([{ path: "/review", element: children }], {
        initialEntries: ["/review?status=draft"],
      });
      return <RouterProvider router={router} />;
    };
    const { result } = renderHook(() => useParamUpdater(), { wrapper });
    act(() => {
      const [, update] = result.current;
      update((p) => p.delete("status"));
      update((p) => p.set("q", "m020"));
    });
    expect(router.state.location.search).toBe("?q=m020");
    expect(result.current[0].get("status")).toBeNull();
    expect(result.current[0].get("q")).toBe("m020");
  });
});
