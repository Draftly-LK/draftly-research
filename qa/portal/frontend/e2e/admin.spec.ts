// F-E35 to F-E41: administration (Phase 08) through the real UI, the emulator's simulated Google
// sign-in and the Firestore emulator with the real rules. Demo data: scripts/src/demo.ts.
// These tests change accounts and assignments, so the demo data is reseeded afterwards.
import { shortVersion } from "../src/lib/format";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { ops, signIn as emulatorSignIn, signOutViaMenu } from "./helpers";

test.describe.configure({ mode: "serial" });

const V = "sqa1-46b358e129bd-f119236b806f-g1";
const FIRESTORE = `http://${process.env.FIRESTORE_EMULATOR_HOST ?? "127.0.0.1:8080"}/v1/projects/demo-draftly-portal/databases/(default)/documents`;
const OWNER = { Authorization: "Bearer owner", "Content-Type": "application/json" };
const BASE = "http://127.0.0.1:4173";

async function signInAdmin(page: Page) {
  await emulatorSignIn(page, "admin@example.test");
  await expect(page.getByRole("heading", { level: 1, name: "Administration" })).toBeVisible({ timeout: 20_000 });
}

async function signInReviewer(page: Page, email: string) {
  await emulatorSignIn(page, email);
  await expect(page.getByRole("heading", { level: 1, name: "Your reviews" })).toBeVisible({ timeout: 20_000 });
}

// Admin sections are links in the shared sidebar (UI enhancement), under the "Administration" group.
const adminNav = (page: Page, name: string) =>
  page.getByRole("navigation", { name: "Main" }).getByRole("link", { name, exact: true });

const tile = (page: Page, label: string) =>
  page
    .locator("dl > div")
    .filter({ has: page.locator("dt", { hasText: new RegExp(`^${label}$`) }) })
    .locator("dd")
    .first();

async function stored(path: string) {
  const res = await fetch(`${FIRESTORE}/${path}`, { headers: OWNER });
  return res.status === 404 ? null : ((await res.json()) as { fields: Record<string, { stringValue?: string }> });
}

test.afterAll(() => {
  ops("demo-seed");
});

test("[F-E35][FR-041][P12-1][P12-2] the overview counts reconcile with the demo data", async ({ page }) => {
  await signInAdmin(page);
  await expect(tile(page, "Active assignments")).toHaveText("19", { timeout: 20_000 });
  await expect(tile(page, "Submitted reviews")).toHaveText("3");
  await expect(tile(page, "Drafts")).toHaveText("3");
  await expect(tile(page, "No review yet")).toHaveText("14");
  await expect(tile(page, "Revoked assignments")).toHaveText("1");
  await expect(tile(page, "Pending approvals")).toHaveText("1");
  const table = page.getByRole("table", { name: "Progress by reviewer for this dataset version" });
  const r01 = table.getByRole("row").filter({ has: page.getByRole("rowheader", { name: "R01" }) });
  await expect(r01.getByRole("cell")).toHaveText(["Active", "10", "3", "2", /\d/, "View"]);
  await expect(page.getByText(/agent|research status/i)).toHaveCount(0);
});

test("[F-E36][FR-003][FR-004][F6] an admin approves the applicant, who then reaches the reviewer home", async ({
  page,
}) => {
  await signInAdmin(page);
  await adminNav(page, "Reviewers").click();
  await page.getByRole("button", { name: "Approve applicant@example.test" }).click();
  const dialog = page.getByRole("dialog", { name: "Approve applicant@example.test" });
  await expect(dialog.getByLabel("Reviewer ID (pseudonym)")).toHaveValue("R04");
  await dialog.getByRole("button", { name: "Approve account" }).click();
  await expect(page.getByText("applicant@example.test approved as R04.")).toBeVisible();
  // Own account and the operator-managed admin account offer no actions.
  await page.getByRole("button", { name: /^Active/ }).click();
  const own = page.getByRole("row").filter({ has: page.getByRole("rowheader", { name: "admin@example.test" }) });
  await expect(own.getByRole("button")).toHaveCount(0);
  await signOutViaMenu(page);
  await signInReviewer(page, "applicant@example.test");
  await expect(page.getByText("Reviewer R04")).toBeVisible();
});

test("[F-E37][FR-040][FR-046][F7][P14] assign with a preview, revoke with confirmation; both are audited", async ({
  page,
}) => {
  await signInAdmin(page);
  await page.goto(`/admin/assignments?dataset=${V}&reviewer=demo-reviewer-2`);
  await page.getByLabel("Question IDs").fill("M001-Q01, M999-Q99 M002-Q03");
  await page.getByRole("button", { name: /^Check 3 questions/ }).click();
  await expect(page.getByText("Preview: 1 new · 1 already assigned · 0 revoked earlier · 1 unknown")).toBeVisible();
  await page.getByRole("button", { name: "Assign 1 question" }).click();
  await expect(page.getByText("1 assigned · 0 skipped · 0 failed")).toBeVisible();
  const aid = `${V}__M001-Q01__demo-reviewer-2`;
  expect((await stored(`assignments/${aid}`))?.fields.assignedBy?.stringValue).toBe("demo-admin");

  await page.getByRole("button", { name: "Revoke M001-Q01" }).click();
  await page.getByRole("dialog", { name: "Revoke M001-Q01?" }).getByRole("button", { name: "Revoke" }).click();
  await expect(page.getByText("M001-Q01 revoked for R02. Their saved work is kept.")).toBeVisible();

  await adminNav(page, "Audit history").click();
  const target = `M001-Q01 for R02 · reviewer.two@example.test (dataset ${shortVersion(V)})`;
  await expect(page.getByRole("row").filter({ hasText: "Question assigned" }).filter({ hasText: target })).toHaveCount(
    1,
  );
  await expect(page.getByRole("row").filter({ hasText: "Assignment revoked" }).filter({ hasText: target })).toHaveCount(
    1,
  );
  await expect(
    page.getByRole("row").filter({ hasText: "Account changed" }).filter({ hasText: "pending → active" }),
  ).toHaveCount(1);
});

test("[F-E38][ST-A3][S30][FR-004] suspension during a session with unsaved text: content removed, text kept, nothing saved", async ({
  page,
  browser,
}) => {
  // Reviewer one is working on a question in their own browser.
  await signInReviewer(page, "reviewer.one@example.test");
  await page.goto(`/review/${V}/M077-Q01`);
  await expect(page.getByRole("heading", { level: 1, name: "Scenario" })).toBeVisible({ timeout: 20_000 });
  const scenario = (await page.locator("#scenario-heading ~ *").first().textContent())?.trim() ?? "";
  expect(scenario.length).toBeGreaterThan(20);
  // Offline, so autosave cannot store the edit before the suspension lands.
  await page.context().setOffline(true);
  await page.getByLabel("Verdict", { exact: true }).selectOption("Unsure");
  await page.getByLabel("Suggestion or unresolved issue", { exact: true }).fill("Unsaved before suspension.");

  // An admin suspends them from another browser.
  const adminContext = await browser.newContext({ baseURL: BASE });
  const admin = await adminContext.newPage();
  try {
    await signInAdmin(admin);
    await adminNav(admin, "Reviewers").click();
    await admin.getByRole("button", { name: /^Active/ }).click();
    await admin.getByRole("button", { name: "Suspend reviewer.one@example.test" }).click();
    const dialog = admin.getByRole("dialog");
    await dialog.getByLabel("Reason (recorded in the audit history)").fill("End-to-end test of suspension");
    await dialog.getByRole("button", { name: "Suspend account" }).click();
    await expect(admin.getByText(/reviewer\.one@example\.test suspended/)).toBeVisible();

    await page.context().setOffline(false);
    await expect(page.getByText("Your access has been paused. Nothing more can be saved.")).toBeVisible({
      timeout: 20_000,
    });
    await expect(page.getByRole("heading", { name: "Scenario" })).toHaveCount(0);
    await expect(page.getByText(scenario, { exact: false })).toHaveCount(0);
    await expect(page.getByRole("complementary", { name: "Citations and sources" })).toHaveCount(0);
    await expect(page.getByLabel("Everything you entered, as plain text")).toHaveValue(/Unsaved before suspension\./);
    await expect(page.getByRole("button", { name: "Submit review" })).toBeDisabled();
    expect(await stored(`reviews/${V}__M077-Q01__demo-reviewer-1`)).toBeNull();

    // Reactivation through the portal restores access.
    await admin.getByRole("button", { name: /^Suspended/ }).click();
    await admin.getByRole("button", { name: "Reactivate reviewer.one@example.test" }).click();
    await admin.getByRole("dialog").getByRole("button", { name: "Reactivate account" }).click();
    await expect(admin.getByText("reviewer.one@example.test reactivated.")).toBeVisible();
  } finally {
    await adminContext.close();
  }
});

test("[F-E39][S27][ST-A4] admin rights revoked while an admin sub-page is open: closed at once, data gone", async ({
  page,
}) => {
  await signInAdmin(page);
  await adminNav(page, "Reviewers").click();
  await page.getByRole("button", { name: /^Active/ }).click();
  await expect(page.getByText("reviewer.two@example.test")).toBeVisible();
  ops("admin", "revoke", "--email", "admin@example.test");
  try {
    await expect(page).toHaveURL(/\/denied$/);
    await expect(page.getByText("reviewer.two@example.test")).toHaveCount(0);
    // A reload never reopens admin pages. Revocation also revokes refresh tokens, but the current ID
    // token stays valid until the client next refreshes it (on focus, at most once a minute, or at
    // expiry), so the reload lands on /denied or, once refreshed, on sign-in. Either way the
    // database refuses admin reads because adminRole is gone (Phase 09: the Phase 08 expectation
    // assumed an immediate sign-out, which Firebase does not guarantee).
    await page.goto("/admin/assignments");
    await expect(page).toHaveURL(/\/denied$|\/sign-in\?next=%2Fadmin%2Fassignments$/);
    await expect(page.getByRole("heading", { level: 1, name: "Assignments" })).toHaveCount(0);
    await expect(page.getByText("reviewer.two@example.test")).toHaveCount(0);
  } finally {
    ops("admin", "grant", "--email", "admin@example.test");
  }
});

test("[F-E40][NFR-07] admin pages have no serious or critical axe violations", async ({ page }) => {
  await signInAdmin(page);
  for (const [path, heading] of [
    ["/admin", "Administration"],
    ["/admin/reviewers", "Reviewers"],
    [`/admin/assignments?dataset=${V}&reviewer=demo-reviewer-1`, "Assignments"],
    ["/admin/datasets", "Datasets"],
    ["/admin/audit", "Audit history"],
    ["/admin/exports", "Research exports"],
  ] as const) {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1, name: heading })).toBeVisible({ timeout: 20_000 });
    await expect(page.getByRole("status").filter({ hasText: /Loading|Counting/ })).toHaveCount(0, { timeout: 20_000 });
    // Same WCAG tag set as F-E2 (foundation.spec.ts); experimental rules are not gated.
    const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze();
    const serious = results.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
    expect(serious, `${path}: ${serious.map((v) => v.id).join(", ")}`).toEqual([]);
  }
});

test("[F-E41][P09-3][FR-042] a reviewer downloads their own submitted reviews; the files equal the operator export", async ({
  page,
}) => {
  await signInReviewer(page, "reviewer.one@example.test");
  await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "History" }).click();
  await expect(page.getByRole("heading", { name: "Download my submitted reviews" })).toBeVisible();
  const out = mkdtempSync(join(tmpdir(), "draftly-own-export-"));
  try {
    ops("export", "--dataset", V, "--out", join(out, "cli"));
    for (const format of ["JSON", "CSV"] as const) {
      const [download] = await Promise.all([
        page.waitForEvent("download"),
        page.getByRole("button", { name: format, exact: true }).click(),
      ]);
      const name = `draftly-review-R01.${format.toLowerCase()}`;
      expect(download.suggestedFilename()).toBe(name);
      const file = join(out, name);
      await download.saveAs(file);
      expect(readFileSync(file, "utf8")).toBe(readFileSync(join(out, "cli", name), "utf8"));
    }
    await expect(page.getByText(/with 3 submitted reviews\./)).toBeVisible();
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
});
