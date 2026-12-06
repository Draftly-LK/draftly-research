// F-E6 to F-E15: authentication and authorisation flows through the real UI, the Auth emulator's
// simulated Google sign-in, and the Firestore emulator with the real rules (Phase 05).
import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { ops, setUserFields, signIn, signOutViaMenu } from "./helpers";

test.describe.configure({ mode: "serial" });

test("[F-E6][FR-002][FR-010] an active reviewer signs in and lands on the reviewer home", async ({ page }) => {
  await signIn(page, "reviewer.one@example.test");
  await expect(page).toHaveURL(/\/review$/);
  await expect(page.getByRole("heading", { level: 1, name: "Your reviews" })).toBeVisible();
  await expect(page.getByText("Reviewer R01")).toBeVisible();
});

test("[F-E7][Phase 05 req 3] the session survives a reload but not a new tab (session persistence)", async ({
  page,
  context,
}) => {
  await signIn(page, "reviewer.one@example.test");
  await expect(page).toHaveURL(/\/review$/);
  await page.reload();
  await expect(page.getByRole("heading", { level: 1, name: "Your reviews" })).toBeVisible();
  const other = await context.newPage();
  await other.goto("/review");
  await expect(other).toHaveURL(/\/sign-in\?next=%2Freview$/);
});

test("[F-E8][FR-005] sign-out clears the session; protected URLs then require sign-in", async ({ page }) => {
  await signIn(page, "reviewer.one@example.test");
  await expect(page).toHaveURL(/\/review$/);
  await signOutViaMenu(page);
  await page.goto("/review");
  await expect(page).toHaveURL(/\/sign-in\?next=%2Freview$/);
  await page.goto("/account");
  await expect(page).toHaveURL(/\/sign-in\?next=%2Faccount$/);
});

test("[F-E9][FR-002][FR-003] a new account is pending; direct URLs lead to the access page; approval moves it on live", async ({
  page,
}) => {
  const email = `new.${Date.now()}@example.test`;
  await signIn(page, email);
  await expect(page.getByRole("heading", { level: 1, name: "Waiting for approval" })).toBeVisible();
  for (const path of ["/review", "/admin", "/account"]) {
    await page.goto(path);
    await expect(page).toHaveURL(/\/access$/);
  }
  await setUserFields(email, { status: "active", reviewerId: "R50" });
  await expect(page).toHaveURL(/\/review$/);
  await expect(page.getByText("Reviewer R50")).toBeVisible();
});

test("[F-E10][FR-003] a suspended account sees the paused page and cannot reach protected pages", async ({ page }) => {
  await signIn(page, "suspended.reviewer@example.test");
  await expect(page.getByRole("heading", { level: 1, name: "Access paused" })).toBeVisible();
  await page.goto("/admin");
  await expect(page).toHaveURL(/\/access$/);
});

test("[F-E11][FR-041][ST-A4] reviewers are denied admin pages; admins reach them", async ({ page }) => {
  await signIn(page, "reviewer.two@example.test");
  await page.goto("/admin");
  await expect(page).toHaveURL(/\/denied$/);
  await expect(page.getByRole("heading", { level: 1, name: "You don't have access to this page" })).toBeVisible();
  await page.getByRole("link", { name: "Go to your home page" }).click();
  await expect(page).toHaveURL(/\/review$/);
  await signOutViaMenu(page);
  await signIn(page, "admin@example.test");
  await expect(page).toHaveURL(/\/admin$/);
  await expect(page.getByRole("heading", { level: 1, name: "Administration" })).toBeVisible();
});

test("[F-E12][FR-005] account switch: the second account sees nothing of the first", async ({ page }) => {
  await signIn(page, "reviewer.one@example.test");
  await expect(page.getByText("Reviewer R01")).toBeVisible();
  await signOutViaMenu(page);
  await signIn(page, "reviewer.two@example.test");
  await expect(page.getByText("Reviewer R02")).toBeVisible();
  await expect(page.getByText("R01")).toHaveCount(0);
  await page.getByRole("button", { name: /account menu/ }).click();
  await expect(page.getByText("reviewer.two@example.test")).toBeVisible();
  await expect(page.getByText("reviewer.one@example.test")).toHaveCount(0);
});

test("[F-E13][FR-004][ST-A3] suspension while signed in takes effect live", async ({ page }) => {
  await signIn(page, "reviewer.two@example.test");
  await expect(page).toHaveURL(/\/review$/);
  await setUserFields("reviewer.two@example.test", { status: "suspended" });
  await expect(page).toHaveURL(/\/access$/);
  await expect(page.getByRole("heading", { level: 1, name: "Access paused" })).toBeVisible();
  await setUserFields("reviewer.two@example.test", { status: "active" });
  await expect(page).toHaveURL(/\/review$/);
});

test("[F-E14][FR-004][ST-A4] a revoked admin claim takes effect when the window regains focus", async ({ page }) => {
  await signIn(page, "admin@example.test");
  await expect(page).toHaveURL(/\/admin$/);
  ops("admin", "revoke", "--email", "admin@example.test");
  try {
    await page.evaluate(() => window.dispatchEvent(new Event("focus")));
    await expect(page).toHaveURL(/\/denied$/);
    await expect(page.getByRole("link", { name: "Audit history" })).toHaveCount(0);
  } finally {
    ops("admin", "grant", "--email", "admin@example.test");
  }
});

test("[F-E25][FR-004][ST-A4] option B: revoking admin rights closes admin pages at once, with no focus or token refresh", async ({
  page,
}) => {
  await signIn(page, "admin@example.test");
  await expect(page).toHaveURL(/\/admin$/);
  ops("admin", "revoke", "--email", "admin@example.test");
  try {
    // No focus event: the live users document (adminRole cleared) is enough.
    await expect(page).toHaveURL(/\/denied$/);
    await expect(page.getByRole("link", { name: "Audit history" })).toHaveCount(0);
  } finally {
    ops("admin", "grant", "--email", "admin@example.test");
  }
});

test("[F-E15][FR-006] a cancelled pop-up leaves the page usable with a plain message", async ({ page }) => {
  await page.goto("/sign-in");
  const popupPromise = page.waitForEvent("popup");
  await page.getByRole("button", { name: "Continue with Google" }).click();
  const popup = await popupPromise;
  await popup.close();
  // Firebase notices a closed pop-up by polling, which can take several seconds.
  await expect(page.getByRole("alert")).toHaveText("Sign-in was cancelled. You can try again.", { timeout: 20_000 });
  await expect(page.getByRole("button", { name: "Continue with Google" })).toBeEnabled();
});

test("[F-E16][NFR-07] sign-in, access, denied, reviewer and account pages have no serious axe violations", async ({
  page,
}) => {
  const scan = async (label: string) => {
    const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze();
    const serious = results.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
    expect(serious.map((v) => `${label}: ${v.id} ${v.help}`)).toEqual([]);
  };
  await page.goto("/sign-in");
  await page.getByRole("heading", { level: 1 }).waitFor();
  await scan("sign-in");
  await signIn(page, "suspended.reviewer@example.test");
  await page.getByRole("heading", { level: 1, name: "Access paused" }).waitFor();
  await scan("access");
  await page.getByRole("button", { name: "Sign out" }).click();
  // Wait for sign-out's own navigation, or it can land after signIn() has opened /sign-in.
  await expect(page).toHaveURL(/\/$/);
  await signIn(page, "reviewer.one@example.test");
  await page.getByRole("heading", { level: 1, name: "Your reviews" }).waitFor();
  await scan("review");
  await page.goto("/account");
  await page.getByRole("heading", { level: 1, name: "Account" }).waitFor();
  await scan("account");
  await page.goto("/admin");
  await page.getByRole("heading", { level: 1 }).waitFor();
  await scan("denied");
});
