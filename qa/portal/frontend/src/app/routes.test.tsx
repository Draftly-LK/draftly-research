// F-C2: route table, landing page content and error pages (P01, P04).
import { render, screen } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import { describe, expect, it } from "vitest";
import { RouteError } from "./route-error";
import { routes } from "./router";

function renderAt(path: string) {
  return render(<RouterProvider router={createMemoryRouter(routes, { initialEntries: [path] })} />);
}

describe("[F-C2] routes", () => {
  it("[P01-2][FR-001] the landing page states the purpose, approval, privacy and no legal advice", async () => {
    renderAt("/");
    expect(await screen.findByRole("heading", { level: 1, name: "Welcome to Draftly." })).toBeTruthy();
    // Purpose (hero), approval, privacy and the no-legal-advice notice (UI enhancement, split screen).
    expect(screen.getByText("Building trust in legal intelligence.")).toBeTruthy();
    expect(screen.getByText(/review statutory answers and supporting legal evidence/)).toBeTruthy();
    expect(screen.getByText("Approved reviewers only")).toBeTruthy();
    expect(screen.getByText(/The research team decides what you can access/)).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Your data" })).toBeTruthy();
    expect(screen.getByText(/does not give legal advice/)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Continue with Google" })).toBeTruthy();
  });

  it("[P04-1][FR-006] unknown paths show the not-found page with one main action", async () => {
    renderAt("/no-such-page/M999-Q01");
    expect(await screen.findByRole("heading", { level: 1, name: "This page doesn't exist" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Go to the home page" }).getAttribute("href")).toBe("/");
  });

  it("[P04-1][NFR-13] a crashing route shows the error boundary with a reference code and no stack trace", async () => {
    const Boom = () => {
      throw Object.assign(new Error("secret review text"), { code: "unavailable" });
    };
    const router = createMemoryRouter(
      [{ errorElement: <RouteError />, children: [{ index: true, element: <Boom /> }] }],
      { initialEntries: ["/"] },
    );
    const spy = console.error;
    console.error = () => undefined;
    render(<RouterProvider router={router} />);
    console.error = spy;
    expect(await screen.findByRole("heading", { name: "Something went wrong" })).toBeTruthy();
    expect(screen.getByText("Reference: unavailable")).toBeTruthy();
    expect(screen.queryByText(/secret review text/)).toBeNull();
  });
});
