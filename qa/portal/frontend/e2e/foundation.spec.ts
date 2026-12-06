// F-E1 to F-E4: Phase 04 smoke tests on the production build (UI_UX_SPECIFICATION.md P01, P04).
import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

test("[F-E1][P01-1][FR-001] landing renders with no Firestore or Google sign-in request", async ({ page }) => {
  const firestoreRequests: string[] = [];
  const googleRequests: string[] = [];
  page.on("request", (r) => {
    const url = r.url();
    if (url.includes(":8080") || url.includes("firestore.googleapis.com")) firestoreRequests.push(url);
    // The landing page shares the sign-in panel but must not load Google's auth iframe until asked.
    if (url.includes("apis.google.com") || url.includes("/__/auth/iframe")) googleRequests.push(url);
  });
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1, name: "Welcome to Draftly." })).toBeVisible();
  await expect(page.getByText("Building trust in legal intelligence.")).toBeVisible();
  await expect(page.getByText(/does not give legal advice/)).toBeVisible();
  await page.waitForLoadState("networkidle");
  expect(firestoreRequests).toEqual([]);
  expect(googleRequests).toEqual([]);
});

test("[F-E2][NFR-07] landing and 404 have no serious or critical axe violations", async ({ page }) => {
  for (const path of ["/", "/no-such-page"]) {
    await page.goto(path);
    await page.getByRole("heading", { level: 1 }).waitFor();
    const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze();
    const serious = results.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
    expect(serious.map((v) => `${path}: ${v.id} ${v.help}`)).toEqual([]);
  }
});

test("[F-E3][NFR-07] the first Tab reaches the skip link, which moves focus to the main content", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("heading", { level: 1 }).waitFor();
  await page.keyboard.press("Tab");
  const skip = page.getByRole("link", { name: "Skip to content" });
  await expect(skip).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/#main$/);
});

test("[F-E4][P04-1][FR-006] unknown paths show the not-found page", async ({ page }) => {
  // /review/:datasetVersion/:questionId is a real (guarded) route since Phase 06.
  await page.goto("/no-such-page/M999-Q01");
  await expect(page.getByRole("heading", { level: 1, name: "This page doesn't exist" })).toBeVisible();
  await page.getByRole("link", { name: "Go to the home page" }).click();
  await expect(page).toHaveURL("http://127.0.0.1:4173/");
});

test("[F-E5][DESIGN_SYSTEM §5] self-hosted fonts load; no third-party font requests", async ({ page }) => {
  const external: string[] = [];
  page.on("request", (r) => {
    if (!r.url().startsWith("http://127.0.0.1:4173")) external.push(r.url());
  });
  await page.goto("/");
  await page.getByRole("heading", { level: 1 }).waitFor();
  await page.evaluate(() => document.fonts.ready);
  const families = await page.evaluate(() =>
    [...document.fonts].filter((f) => f.status === "loaded").map((f) => f.family.replaceAll('"', "")),
  );
  expect(families).toEqual(expect.arrayContaining(["IBM Plex Sans", "Source Serif 4"]));
  expect(external.filter((u) => /fonts\.(googleapis|gstatic)\.com/.test(u))).toEqual([]);
});
