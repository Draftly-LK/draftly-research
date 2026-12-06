// F-E46 to F-E51 (UI enhancement): the collapsible sidebar, mobile drawer, account page close, and
// the split-screen landing and sign-in pages, on the production build with the emulators.
// One test types into a review, so the demo data is reseeded afterwards.
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { ops, signIn as emulatorSignIn, signOutViaMenu } from "./helpers";

test.describe.configure({ mode: "serial" });

const V = "sqa1-46b358e129bd-f119236b806f-g1";
const main = (page: Page) => page.getByRole("navigation", { name: "Main" });

async function signIn(page: Page, email: string, heading: string) {
  await emulatorSignIn(page, email);
  await expect(page.getByRole("heading", { level: 1, name: heading })).toBeVisible({ timeout: 20_000 });
}

async function axe(page: Page, label: string) {
  const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze();
  const serious = results.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
  expect(serious.map((v) => `${label}: ${v.id} ${v.help}`)).toEqual([]);
}

test.afterAll(() => {
  ops("demo-seed");
});

test("[F-E46][UI-NAV] the sidebar collapses and expands, keeps the logo and toggle on one row, and remembers the choice", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await signIn(page, "reviewer.one@example.test", "Your reviews");
  const aside = page.locator("aside[data-collapsed]");
  const toggle = page.getByRole("button", { name: "Collapse sidebar" });
  const home = page.getByRole("link", { name: "Draftly Research home" });
  // Same row: the vertical centres of the logo link and the toggle are within 2 px.
  const [a, b] = [await home.boundingBox(), await toggle.boundingBox()];
  expect(Math.abs(a!.y + a!.height / 2 - (b!.y + b!.height / 2))).toBeLessThanOrEqual(2);
  expect((await aside.boundingBox())!.width).toBe(248);
  await axe(page, "expanded");

  await toggle.click();
  const expand = page.getByRole("button", { name: "Expand sidebar" });
  await expect(expand).toHaveAttribute("aria-expanded", "false");
  await expect.poll(async () => (await aside.boundingBox())!.width).toBe(64);
  // Collapsed links keep their names, and the main area grows into the space.
  await expect(main(page).getByRole("link", { name: "History" })).toBeVisible();
  const mainBox = await page.locator("main#main").boundingBox();
  expect(mainBox!.x).toBe(64);
  // The tooltip appears on keyboard focus.
  await main(page).getByRole("link", { name: "Guide" }).focus();
  const tooltip = main(page).locator("span[aria-hidden='true']", { hasText: /^Guide$/ });
  await expect(tooltip).toHaveCSS("opacity", "1");
  await axe(page, "collapsed");

  await page.reload();
  await expect(page.getByRole("button", { name: "Expand sidebar" })).toBeVisible({ timeout: 20_000 });
  await page.getByRole("button", { name: "Expand sidebar" }).press("Enter");
  await expect(page.getByRole("button", { name: "Collapse sidebar" })).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem("draftly.sidebar"))).toBe("expanded");
});

test("[F-E47][UI-NAV][FR-033] unsaved review text survives sidebar toggles, and collapsing widens the workspace", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await signIn(page, "reviewer.one@example.test", "Your reviews");
  await page.goto(`/review/${V}/M091-Q01`);
  await expect(page.getByRole("heading", { level: 1, name: "Scenario" })).toBeVisible({ timeout: 20_000 });
  const note = page.getByLabel("Suggestion or unresolved issue", { exact: true });
  // Expanded at 1440 px: the queue is a rail; collapsed, the content area is wide enough for it inline.
  await expect(page.getByRole("navigation", { name: "Question list" })).toBeVisible();
  // The note field appears once the verdict is "Unsure" or "Needs changes".
  await page.getByLabel("Verdict", { exact: true }).selectOption("Unsure");
  await note.fill("Typed before the sidebar moved.");
  await page.getByRole("button", { name: "Collapse sidebar" }).click();
  await expect(page.locator("aside[aria-label='Question list']")).toBeVisible();
  await expect(note).toHaveValue("Typed before the sidebar moved.");
  await note.press("End");
  await note.pressSequentially(" More.");
  await page.getByRole("button", { name: "Expand sidebar" }).click();
  await expect(note).toHaveValue("Typed before the sidebar moved. More.");
  await expect(page.getByTestId("save-status")).toHaveText(/^Saved/, { timeout: 10_000 });
});

test("[F-E48][UI-NAV][NFR-08] below 1024 px the navigation is a keyboard-usable drawer", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await signIn(page, "admin@example.test", "Administration");
  await expect(main(page)).toHaveCount(0);
  const open = page.getByRole("button", { name: "Open navigation" });
  await open.click();
  const drawer = page.getByRole("dialog", { name: "Navigation" });
  await expect(drawer).toBeVisible();
  await axe(page, "drawer");
  await page.keyboard.press("Escape");
  await expect(drawer).toBeHidden();
  await expect(open).toBeFocused();
  await open.press("Enter");
  await expect(drawer).toBeVisible();
  await drawer.getByRole("link", { name: "Guide" }).focus();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/guide$/);
  await expect(drawer).toBeHidden();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(1);
  // The account menu opens inside the drawer and its items work (the modal drawer makes the rest of
  // the page inert, so a menu rendered outside it could not be used).
  await open.click();
  await drawer.getByRole("button", { name: /account menu/ }).click();
  await drawer.getByRole("menuitem", { name: "Account" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Account" })).toBeVisible();
  await signOutViaMenu(page);
});

test("[F-E49][UI-NAV][FR-005] the account page closes back to where the user came from", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await signIn(page, "reviewer.one@example.test", "Your reviews");
  await main(page).getByRole("link", { name: "History" }).click();
  await page.getByRole("button", { name: /account menu/ }).click();
  await page.getByRole("menuitem", { name: "Account" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Account" })).toBeVisible();
  await page.getByRole("button", { name: "Close account page" }).click();
  await expect(page).toHaveURL(/\/history$/);
  // Opened directly: Close goes to the user's home page.
  await page.goto("/account");
  await expect(page.getByRole("heading", { level: 1, name: "Account" })).toBeVisible({ timeout: 20_000 });
  await page.getByRole("button", { name: "Close account page" }).click();
  await expect(page).toHaveURL(/\/review$/);
});

test("[F-E50][UI-NAV][FR-002] Google sign-in works from the landing page; signed in, the landing page links to the workspace", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1, name: "Welcome to Draftly." })).toBeVisible();
  await emulatorSignIn(page, "reviewer.one@example.test");
  await expect(page).toHaveURL(/\/review$/, { timeout: 20_000 });
  await page.goto("/");
  await expect(page.getByRole("link", { name: "Go to your workspace" })).toBeVisible({ timeout: 20_000 });
  await expect(page.getByRole("button", { name: "Continue with Google" })).toHaveCount(0);
  await page.getByRole("link", { name: "Go to your workspace" }).click();
  await expect(page).toHaveURL(/\/review$/);
});

test("[F-E51][UI-NAV][NFR-07] the split-screen sign-in page is accessible at desktop and phone widths", async ({
  page,
}) => {
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/sign-in");
    await expect(page.getByRole("heading", { level: 1, name: "Welcome to Draftly." })).toBeVisible();
    await expect(page.getByText("Building trust in legal intelligence.")).toBeVisible();
    await expect(page.getByRole("button", { name: "Continue with Google" })).toBeVisible();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow, `${width}: horizontal overflow`).toBeLessThanOrEqual(1);
    await axe(page, `sign-in ${width}`);
  }
});
