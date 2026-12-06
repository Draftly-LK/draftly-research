// F-E42 to F-E45 (Phase 09): production headers and Content Security Policy compatibility, and the
// layouts at desktop, laptop, tablet and phone widths. The preview server serves the headers from
// firebase.json (security-headers.ts), so a CSP violation anywhere in these flows fails the run.
import { expect, test, type Page } from "@playwright/test";
import { signIn as emulatorSignIn, signOutViaMenu } from "./helpers";

test.describe.configure({ mode: "serial" });
// Desktop baseline: with the sidebar expanded (248 px), the evidence pane is inline from 1288 px, so
// the 1280 px default would open it as a drawer (that layout is covered by F-E34 and F-E44).
test.use({ viewport: { width: 1440, height: 900 } });

const V = "sqa1-46b358e129bd-f119236b806f-g1";

/** Collect CSP violations and uncaught errors reported by the page. */
function watch(page: Page) {
  const problems: string[] = [];
  page.on("console", (m) => {
    if (m.type() === "error" && /Content.Security.Policy|Refused to/i.test(m.text())) problems.push(m.text());
  });
  page.on("pageerror", (e) => problems.push(`pageerror: ${e.message}`));
  // Violations reported by the page itself, including ones a library catches and ignores.
  void page.addInitScript(() => {
    document.addEventListener("securitypolicyviolation", (e) =>
      console.error(`Content-Security-Policy violation: ${e.violatedDirective} from ${e.sourceFile}:${e.lineNumber}`),
    );
  });
  return problems;
}

async function signIn(page: Page, email: string, heading: string) {
  await emulatorSignIn(page, email);
  await expect(page.getByRole("heading", { level: 1, name: heading })).toBeVisible({ timeout: 20_000 });
}

test("[F-E42][NFR-12] every page carries the production security headers", async ({ request }) => {
  for (const path of ["/", "/sign-in", `/review/${V}/M001-Q01`, "/admin"]) {
    const res = await request.get(path);
    expect(res.status(), path).toBe(200);
    const h = res.headers();
    expect(h["content-security-policy"], path).toContain("default-src 'self'");
    expect(h["content-security-policy"], path).toContain("frame-ancestors 'none'");
    expect(h["content-security-policy"], path).toContain("object-src 'none'");
    expect(h["x-content-type-options"], path).toBe("nosniff");
    expect(h["x-frame-options"], path).toBe("DENY");
    expect(h["referrer-policy"], path).toBe("strict-origin-when-cross-origin");
    expect(h["cross-origin-opener-policy"], path).toBe("same-origin-allow-popups");
  }
});

test("[F-E43][NFR-12] sign-in, review, statute source and admin pages run under the CSP without violations", async ({
  page,
}) => {
  const problems = watch(page);
  await page.goto("/");
  await signIn(page, "reviewer.one@example.test", "Your reviews");
  await page.goto(`/review/${V}/M047-Q01`);
  await expect(page.getByRole("heading", { level: 1, name: "Scenario" })).toBeVisible({ timeout: 20_000 });
  await page
    .getByText(/^Claims and citations/)
    .first()
    .click();
  await page.locator("[data-citation-link]").first().click();
  await expect(page.getByRole("button", { name: "Back to citations" })).toBeVisible();
  await expect(page.getByTestId("section-body").or(page.getByText("Source text could not be loaded."))).toBeVisible();
  await signOutViaMenu(page);
  await signIn(page, "admin@example.test", "Administration");
  for (const path of ["/admin/reviewers", "/admin/assignments", "/admin/audit", "/admin/exports"]) {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible({ timeout: 20_000 });
  }
  expect(problems).toEqual([]);
});

test("[F-E44][NFR-08][P06-3] desktop, laptop, tablet and phone: navigation, workspace panes and admin navigation", async ({
  page,
}) => {
  const problems = watch(page);
  await page.setViewportSize({ width: 1440, height: 900 });
  await signIn(page, "reviewer.one@example.test", "Your reviews");
  const sizes = [
    // The workspace breakpoints are measured from the content area, so with the sidebar expanded
    // (248 px, the default) the queue is inline from 1528 px and the evidence from 1288 px.
    { name: "wide desktop", width: 1920, height: 1080, queue: "inline", evidence: "inline" },
    { name: "desktop", width: 1440, height: 900, queue: "rail", evidence: "inline" },
    { name: "laptop", width: 1100, height: 800, queue: "drawer", evidence: "drawer" },
    { name: "tablet", width: 820, height: 1180, queue: "drawer", evidence: "drawer" },
    { name: "phone", width: 390, height: 844, queue: "drawer", evidence: "drawer" },
  ] as const;
  for (const s of sizes) {
    await page.setViewportSize({ width: s.width, height: s.height });
    await page.goto(`/review/${V}/M047-Q01`);
    await expect(page.getByRole("heading", { level: 1, name: "Scenario" }), s.name).toBeVisible({ timeout: 20_000 });
    const queueInline = page.locator("aside[aria-label='Question list']");
    const rail = page.getByRole("navigation", { name: "Question list" });
    await expect(queueInline, s.name).toHaveCount(s.queue === "inline" ? 1 : 0);
    await expect(rail, s.name).toHaveCount(s.queue === "rail" ? 1 : 0);
    if (s.queue !== "inline") {
      await page.getByRole("button", { name: "Questions" }).click();
      const list = page.getByRole("dialog", { name: "Question list" });
      await expect(list, s.name).toBeVisible();
      await list.getByRole("button", { name: "Close" }).click();
      await expect(list, s.name).toBeHidden();
    }
    const citationsButton = page.getByRole("button", { name: "Citations" });
    await expect(citationsButton, s.name).toHaveCount(s.evidence === "drawer" ? 1 : 0);
    // Nothing overflows the viewport sideways (reading must not need horizontal scrolling).
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow, `${s.name}: horizontal overflow`).toBeLessThanOrEqual(1);
  }
  await page.setViewportSize({ width: 1440, height: 900 });
  await signOutViaMenu(page);
  await signIn(page, "admin@example.test", "Administration");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("button", { name: "Open navigation" }).click();
  await page.getByRole("dialog", { name: "Navigation" }).getByRole("link", { name: "Reviewers", exact: true }).click();
  await expect(page.getByRole("dialog", { name: "Navigation" })).toBeHidden();
  await expect(page.getByRole("heading", { level: 1, name: "Reviewers" })).toBeVisible();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow, "phone admin: horizontal overflow").toBeLessThanOrEqual(1);
  expect(problems).toEqual([]);
});

test("[F-E45][NFR-08] a module that cannot be downloaded shows a plain message, not an endless loading screen", async ({
  page,
}) => {
  await signIn(page, "admin@example.test", "Administration");
  // Simulate a dropped connection for the administration module only (both attempts fail).
  let attempts = 0;
  await page.route(/\/assets\/admin-repo-[^/]+\.js$/, (route) => {
    attempts += 1;
    return route.abort("internetdisconnected");
  });
  await page.goto("/admin/reviewers");
  await expect(page.getByRole("alert")).toContainText("The portal could not finish loading", { timeout: 20_000 });
  await expect(page.getByRole("button", { name: "Reload the page" })).toBeVisible();
  // Chromium and Firefox re-request the file on the retry (2 attempts measured in Phase 09); WebKit
  // was not measured locally, so only one attempt is required here.
  expect(attempts).toBeGreaterThanOrEqual(1);
  // With the connection back, reloading recovers.
  await page.unroute(/\/assets\/admin-repo-[^/]+\.js$/);
  await page.getByRole("button", { name: "Reload the page" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Reviewers" })).toBeVisible({ timeout: 20_000 });
});
