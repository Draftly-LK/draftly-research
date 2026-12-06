// UI enhancement: the signed-in shell (collapsible sidebar, header breadcrumbs, mobile drawer).
import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createMemoryRouter, RouterProvider } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AppShell, crumbsFor } from "./app-shell";
import { SIDEBAR_COLLAPSED_PX, SIDEBAR_EXPANDED_PX, useSidebarInset } from "./sidebar";

let viewport = 1440;
beforeEach(() => {
  viewport = 1440;
  window.localStorage.clear();
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: viewport >= Number(/min-width:\s*(\d+)px/.exec(query)?.[1] ?? 0),
    media: query,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  }));
});
afterEach(() => vi.unstubAllGlobals());

/** A page that shows the inset it receives and holds unsaved text in local state. */
function Page({ name }: { name: string }) {
  const inset = useSidebarInset();
  return (
    <div>
      <h1>{name}</h1>
      <p data-testid="inset">{inset}</p>
      <label>
        Comment
        <textarea />
      </label>
    </div>
  );
}

function renderShell(path: string, { isAdmin = false } = {}) {
  const onSignOut = vi.fn(async () => true);
  const router = createMemoryRouter(
    [
      {
        element: (
          <AppShell reviewerId="R01" email="reviewer.one@example.test" isAdmin={isAdmin} onSignOut={onSignOut} />
        ),
        children: [
          { path: "/review", element: <Page name="Your reviews" /> },
          { path: "/review/:datasetId/:questionId", element: <Page name="Scenario" /> },
          { path: "/history", element: <Page name="History" /> },
          { path: "/guide", element: <Page name="Guide" /> },
          { path: "/account", element: <Page name="Account" /> },
          { path: "/admin", element: <Page name="Administration" /> },
          { path: "/admin/reviewers", element: <Page name="Reviewers" /> },
        ],
      },
      { path: "/", element: <h1>Signed out</h1> },
    ],
    { initialEntries: [path] },
  );
  render(<RouterProvider router={router} />);
  return { router, onSignOut };
}

const main = () => screen.getByRole("navigation", { name: "Main" });
const sidebar = () => main().closest("aside") as HTMLElement;

describe("[UI-NAV] signed-in shell", () => {
  it("[UI-NAV-1] the sidebar starts expanded with the logo and collapse button on one row", async () => {
    renderShell("/review");
    await screen.findByRole("heading", { name: "Your reviews" });
    const toggle = screen.getByRole("button", { name: "Collapse sidebar" });
    const home = screen.getByRole("link", { name: "Draftly Research home" });
    expect(toggle.getAttribute("aria-expanded")).toBe("true");
    expect(toggle.parentElement).toBe(home.parentElement);
    expect(sidebar().style.width).toBe(`${SIDEBAR_EXPANDED_PX}px`);
    expect(screen.getByTestId("inset").textContent).toBe(String(SIDEBAR_EXPANDED_PX));
    expect(within(main()).getByRole("link", { name: "Reviews" }).getAttribute("aria-current")).toBe("page");
  });

  it("[UI-NAV-2] collapsing keeps every link named and remembers the choice", async () => {
    const user = userEvent.setup();
    renderShell("/review");
    await user.click(await screen.findByRole("button", { name: "Collapse sidebar" }));
    const expand = screen.getByRole("button", { name: "Expand sidebar" });
    expect(expand.getAttribute("aria-expanded")).toBe("false");
    expect(sidebar().style.width).toBe(`${SIDEBAR_COLLAPSED_PX}px`);
    expect(screen.getByTestId("inset").textContent).toBe(String(SIDEBAR_COLLAPSED_PX));
    for (const name of ["Reviews", "History", "Guide"]) {
      expect(within(main()).getByRole("link", { name }).getAttribute("aria-label")).toBe(name);
    }
    expect(window.localStorage.getItem("draftly.sidebar")).toBe("collapsed");
    await user.click(expand);
    expect(window.localStorage.getItem("draftly.sidebar")).toBe("expanded");
  });

  it("[UI-NAV-3] a stored collapsed preference is applied on the next visit", async () => {
    window.localStorage.setItem("draftly.sidebar", "collapsed");
    renderShell("/history");
    expect(await screen.findByRole("button", { name: "Expand sidebar" })).toBeTruthy();
    expect(sidebar().style.width).toBe(`${SIDEBAR_COLLAPSED_PX}px`);
  });

  it("[UI-NAV-4] reviewers see only the workspace group; administrators also see administration", async () => {
    renderShell("/review");
    await screen.findByRole("heading", { name: "Your reviews" });
    expect(within(main()).queryByText("Administration")).toBeNull();
    expect(within(main()).queryByRole("link", { name: "Reviewers" })).toBeNull();
    act(() => {
      // Remount as an administrator.
      document.body.innerHTML = "";
    });
    renderShell("/admin", { isAdmin: true });
    await screen.findByRole("heading", { name: "Administration", level: 1 });
    for (const name of ["Overview", "Reviewers", "Assignments", "Datasets", "Audit history", "Exports"]) {
      expect(within(main()).getByRole("link", { name })).toBeTruthy();
    }
    expect(within(main()).getByRole("link", { name: "Reviews" })).toBeTruthy();
  });

  it("[UI-NAV-5] the toggle works from the keyboard and leaves unsaved page text alone", async () => {
    const user = userEvent.setup();
    renderShell("/review/v1/M001-Q01");
    await user.type(await screen.findByRole("textbox", { name: "Comment" }), "Draft note");
    screen.getByRole("button", { name: "Collapse sidebar" }).focus();
    await user.keyboard("{Enter}");
    expect(screen.getByRole("button", { name: "Expand sidebar" })).toBeTruthy();
    await user.keyboard(" ");
    expect(screen.getByRole("button", { name: "Collapse sidebar" })).toBeTruthy();
    expect((screen.getByRole("textbox", { name: "Comment" }) as HTMLTextAreaElement).value).toBe("Draft note");
  });

  it("[UI-NAV-6] below 1024 px the navigation is a drawer that closes from its Close button and after a pick", async () => {
    viewport = 820;
    const user = userEvent.setup();
    const { router } = renderShell("/review");
    await screen.findByRole("heading", { name: "Your reviews" });
    expect(screen.queryByRole("navigation", { name: "Main" })).toBeNull();
    expect(screen.getByTestId("inset").textContent).toBe("0");
    const open = screen.getByRole("button", { name: "Open navigation" });
    await user.click(open);
    expect(screen.getByRole("dialog", { name: "Navigation" })).toBeTruthy();
    // Escape is the browser's native dialog behaviour (jsdom has none); the e2e suite covers it.
    await user.click(within(screen.getByRole("dialog", { name: "Navigation" })).getByRole("button", { name: "Close" }));
    expect(screen.queryByRole("dialog", { name: "Navigation" })).toBeNull();
    await user.click(open);
    await user.click(within(screen.getByRole("dialog", { name: "Navigation" })).getByRole("link", { name: "History" }));
    expect(router.state.location.pathname).toBe("/history");
    expect(screen.queryByRole("dialog", { name: "Navigation" })).toBeNull();
  });

  it("[UI-NAV-7] the account menu opens the account page and signs out", async () => {
    const user = userEvent.setup();
    const { router, onSignOut } = renderShell("/review");
    await user.click(await screen.findByRole("button", { name: /account menu/ }));
    await user.click(screen.getByRole("menuitem", { name: "Account" }));
    expect(router.state.location.pathname).toBe("/account");
    await user.click(screen.getByRole("button", { name: /account menu/ }));
    await user.click(screen.getByRole("menuitem", { name: "Sign out" }));
    expect(onSignOut).toHaveBeenCalledTimes(1);
    await screen.findByRole("heading", { name: "Signed out" });
  });

  it("[UI-NAV-8] the header shows breadcrumbs for the current page", async () => {
    renderShell("/review/v1/M001-Q01");
    const crumbs = await screen.findByRole("navigation", { name: "Breadcrumb" });
    expect(within(crumbs).getByRole("link", { name: "Reviews" }).getAttribute("href")).toBe("/review");
    expect(within(crumbs).getByText("M001-Q01").getAttribute("aria-current")).toBe("page");
  });
});

describe("[UI-NAV] crumbsFor", () => {
  it.each([
    ["/review", ["Workspace", "Reviews"]],
    ["/review/v1/M001-Q01", ["Workspace", "Reviews", "M001-Q01"]],
    ["/history", ["Workspace", "History"]],
    ["/guide", ["Workspace", "Guide"]],
    ["/account", ["Account"]],
    ["/admin", ["Administration", "Overview"]],
    ["/admin/audit", ["Administration", "Audit history"]],
    ["/admin/unknown", ["Administration", "Overview"]],
    ["/denied", []],
  ])("%s", (path, labels) => {
    expect(crumbsFor(path).map((c) => c.label)).toEqual(labels);
  });
});
