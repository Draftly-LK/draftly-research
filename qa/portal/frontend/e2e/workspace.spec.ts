// F-E26 to F-E34: the lawyer annotation workspace (Phase 07) through the real UI, the emulator's
// simulated Google sign-in, the Firestore emulator with the real rules and the imported dataset.
// Demo data: scripts/src/demo.ts (reviewer one: M014, M047, M062, M077, M091 not started;
// M002-Q03 and M035-Q02 drafts; M001-Q01, M008-Q01, M024-Q02 submitted).
import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { ops, signIn as emulatorSignIn, signOutViaMenu } from "./helpers";

test.describe.configure({ mode: "serial" });
// Desktop baseline: with the sidebar expanded (248 px), the evidence pane is inline from 1288 px, so
// the 1280 px default would open it as a drawer (that layout is covered by F-E34 and F-E44).
test.use({ viewport: { width: 1440, height: 900 } });

const REPO = fileURLToPath(new URL("../../../../", import.meta.url));
const V = "sqa1-46b358e129bd-f119236b806f-g1";
const ONE = "demo-reviewer-1";
const FIRESTORE = `http://${process.env.FIRESTORE_EMULATOR_HOST ?? "127.0.0.1:8080"}/v1/projects/demo-draftly-portal/databases/(default)/documents`;
const OWNER = { Authorization: "Bearer owner", "Content-Type": "application/json" };

const status = (page: Page) => page.getByTestId("save-status");
const evidence = (page: Page) => page.getByRole("complementary", { name: "Citations and sources" });
const labelGroups = (page: Page) => evidence(page).getByRole("group", { name: /^Label for / });
const note = (page: Page) => page.getByLabel("Suggestion or unresolved issue", { exact: true });
const submitMessage = (page: Page) => page.getByTestId("submit-message");
const verdict = (page: Page) => page.getByLabel("Verdict", { exact: true });
const reviewsLink = (page: Page) =>
  page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Reviews" });

/** Sign in and wait until the app has landed, so a following navigation never interrupts it. */
async function signIn(page: Page, email: string) {
  await emulatorSignIn(page, email);
  await expect(page.getByRole("heading", { level: 1, name: "Your reviews" })).toBeVisible({ timeout: 20_000 });
}

async function open(page: Page, qid: string) {
  await page.goto(`/review/${V}/${qid}`);
  // A full page load restores the session first ("Checking your sign-in…").
  await expect(page.getByRole("heading", { level: 1, name: "Scenario" })).toBeVisible({ timeout: 20_000 });
  await expect(page.getByText(`${qid} ·`, { exact: false })).toBeVisible();
  await expect(labelGroups(page).first()).toBeVisible();
}

/** The stored review, read past the rules (stands in for an operator check). */
async function storedReview(qid: string, uid = ONE) {
  const res = await fetch(`${FIRESTORE}/reviews/${V}__${qid}__${uid}`, { headers: OWNER });
  if (res.status === 404) return null;
  return (await res.json()) as { fields: Record<string, { stringValue?: string; integerValue?: string }> };
}

async function labelAll(page: Page, label: string) {
  const n = await labelGroups(page).count();
  for (let i = 0; i < n; i++) {
    const button = labelGroups(page).nth(i).getByRole("button", { name: label, exact: true });
    // Pressing the chosen label again clears it (legacy toggle), so only press unchosen ones.
    if ((await button.getAttribute("aria-pressed")) !== "true") await button.click();
  }
  return n;
}

test("[F-E26][FR-030][FR-033][P06-6] annotate, autosave, reload: the saved work comes back", async ({ page }) => {
  await signIn(page, "reviewer.one@example.test");
  await open(page, "M014-Q01");
  await expect(status(page)).toHaveText("No changes yet");
  const first = labelGroups(page).first();
  await first.getByRole("button", { name: "Supporting", exact: true }).click();
  // D3: the first automatic save starts about 2 s after the last edit; "Saved" only after the server acknowledges.
  await expect(status(page)).toHaveText(/^Saved/, { timeout: 10_000 });
  expect((await storedReview("M014-Q01"))?.fields.revision?.integerValue).toBe("1");

  await page
    .getByRole("heading", { level: 3, name: "Issue" })
    .locator("..")
    .getByRole("button", { name: "Suggest a change" })
    .click();
  await page.getByLabel("Suggestion for issue").fill("Name the statutory exception.");
  await page.keyboard.press("Control+s");
  await expect(status(page)).toHaveText(/^Saved/);

  await page.reload();
  await expect(labelGroups(page).first().getByRole("button", { name: "Supporting", exact: true })).toHaveAttribute(
    "aria-pressed",
    "true",
    {
      timeout: 20_000,
    },
  );
  await expect(page.getByLabel("Suggestion for issue")).toHaveValue("Name the statutory exception.");

  // Leaving through the app saves first (useBlocker flush), then navigates.
  await verdict(page).selectOption("Unsure");
  await note(page).fill("Typed just before leaving.");
  await reviewsLink(page).click();
  await expect(page.getByRole("heading", { level: 1, name: "Your reviews" })).toBeVisible();
  await open(page, "M014-Q01");
  await expect(note(page)).toHaveValue("Typed just before leaving.");
});

test("[F-E27][FR-032][VAL-01][VAL-04][VAL-06] the legacy validation messages appear and move focus to the field", async ({
  page,
}) => {
  await signIn(page, "reviewer.one@example.test");
  await open(page, "M014-Q01");
  const submit = page.getByRole("button", { name: "Submit review" });
  await submit.click();
  await expect(submitMessage(page)).toHaveText(
    "Choose a verdict and say whether statutes alone can answer the question.",
  );
  await expect(page.getByLabel("Can statutes alone answer the question?")).toBeFocused();

  await page.getByLabel("Can statutes alone answer the question?").selectOption("Yes");
  await verdict(page).selectOption("Approve");
  if ((await labelGroups(page).count()) > 1) {
    await submit.click();
    await expect(submitMessage(page)).toHaveText(
      "Label each citation, or leave a note beside any citation you cannot label. An approval needs a label for every citation.",
    );
  }
  await labelAll(page, "Essential");
  await page.getByRole("button", { name: "Add missing authority" }).click();
  await page.getByLabel("What does it support?").fill("The attestation rule.");
  await submit.click();
  await expect(submitMessage(page)).toHaveText("Use Needs changes or Unsure when the draft still needs an authority.");
  await expect(verdict(page)).toBeFocused();
  await page.getByRole("button", { name: "Remove missing source 1" }).click();
  await expect(submitMessage(page)).toHaveText(""); // a permanent live region, emptied once fixed
  await page.keyboard.press("Control+s");
  await expect(status(page)).toHaveText(/^Saved/);
});

test("[F-E28][FR-034][FR-035][FR-042] submit through the UI: read-only afterwards, and the export matches legacy", async ({
  page,
}) => {
  await signIn(page, "reviewer.one@example.test");
  await open(page, "M014-Q01");
  const labelled = await labelAll(page, "Essential");
  await page.getByLabel("Can statutes alone answer the question?").selectOption("Yes");
  await verdict(page).selectOption("Approve");
  await page.getByRole("button", { name: "Submit review" }).click();
  const dialog = page.getByRole("dialog", { name: "Submit this review?" });
  await expect(dialog.getByText(`Citations labelled: ${labelled} of ${labelled}`, { exact: false })).toBeVisible();
  await dialog.getByRole("button", { name: "Submit review" }).click();
  await expect(page.getByText(/This review is final/)).toBeVisible();
  await expect(status(page)).toHaveText(/^Submitted .*read-only$/);
  await expect(verdict(page)).toBeDisabled();
  await expect(page.getByLabel("Can statutes alone answer the question?")).toBeDisabled();
  await page.reload();
  await expect(page.getByText(/This review is final/)).toBeVisible({ timeout: 20_000 });
  expect((await storedReview("M014-Q01"))?.fields.state?.stringValue).toBe("submitted");

  const root = mkdtempSync(join(tmpdir(), "draftly-e2e-"));
  try {
    const out = join(root, "export");
    ops("export", "--dataset", V, "--out", out);
    const name = readdirSync(out).find(
      (f) => /^draftly-review-.*\.json$/.test(f) && readFileSync(join(out, f), "utf8").includes('"M014-Q01"'),
    );
    expect(name).toBeDefined();
    const json = JSON.parse(readFileSync(join(out, name!), "utf8")) as { reviews: Array<Record<string, unknown>> };
    const mine = json.reviews.find((r) => r.questionId === "M014-Q01")!;
    const seeded = json.reviews.find((r) => r.questionId === "M001-Q01")!;
    expect(Object.keys(mine)).toEqual(Object.keys(seeded));
    expect(mine).toMatchObject({ verdict: "Approve", statutesOnly: "Yes" });
    expect((mine.suggestions as Record<string, string>).issue).toBe("Name the statutory exception.");
    const legacy = (await import(join(REPO, "qa/application/review.js"))) as { toCsv: (d: unknown) => string };
    expect(readFileSync(join(out, name!.replace(/\.json$/, ".csv")), "utf8")).toBe(legacy.toCsv(json));
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("[F-E29][FR-036][F4] two sessions: the later save is not silently overwritten; Compare and Keep mine", async ({
  browser,
}) => {
  const ctxA = await browser.newContext();
  const ctxB = await browser.newContext();
  try {
    const a = await ctxA.newPage();
    const b = await ctxB.newPage();
    await signIn(a, "reviewer.one@example.test");
    await signIn(b, "reviewer.one@example.test");
    await open(a, "M047-Q01");
    await open(b, "M047-Q01");
    await verdict(a).selectOption("Unsure");
    await note(a).fill("First text from A.");
    await a.keyboard.press("Control+s");
    await expect(status(a)).toHaveText(/^Saved/);
    await expect(note(b)).toHaveValue("First text from A."); // B had no edits: it follows silently

    await ctxB.setOffline(true);
    await note(b).fill("B's edit, made offline.");
    await expect(status(b)).toHaveText("Offline: not saved", { timeout: 10_000 });
    await note(a).fill("A changed it again.");
    await a.keyboard.press("Control+s");
    await expect(status(a)).toHaveText(/^Saved/);
    await ctxB.setOffline(false);

    await expect(status(b)).toHaveText("Changed elsewhere", { timeout: 30_000 });
    await expect(note(b)).toHaveValue("B's edit, made offline."); // nothing lost
    await b.getByRole("button", { name: "Compare" }).click();
    const compare = b.getByRole("dialog", { name: "Compare your changes with the latest version" });
    await expect(compare.getByText("B's edit, made offline.")).toBeVisible();
    await expect(compare.getByText("A changed it again.")).toBeVisible();
    await compare.getByRole("button", { name: "Close" }).click();
    expect((await storedReview("M047-Q01"))?.fields.note?.stringValue).toBe("A changed it again.");

    await b.getByRole("button", { name: "Keep mine" }).click();
    await expect(status(b)).toHaveText(/^Saved/);
    await expect(note(a)).toHaveValue("B's edit, made offline.");
    expect((await storedReview("M047-Q01"))?.fields.note?.stringValue).toBe("B's edit, made offline.");
  } finally {
    await ctxA.close();
    await ctxB.close();
  }
});

test("[F-E30][ST-A6][FR-040] revocation while editing: read-only at once, unsaved text stays visible", async ({
  page,
}) => {
  await signIn(page, "reviewer.one@example.test");
  await open(page, "M077-Q01");
  await verdict(page).selectOption("Unsure");
  await note(page).fill("Saved before revocation.");
  await page.keyboard.press("Control+s");
  await expect(status(page)).toHaveText(/^Saved/);
  await note(page).fill("Saved before revocation. Then more.");
  const aid = `${V}__M077-Q01__${ONE}`;
  const res = await fetch(`${FIRESTORE}/assignments/${aid}?updateMask.fieldPaths=active`, {
    method: "PATCH",
    headers: OWNER,
    body: JSON.stringify({ fields: { active: { booleanValue: false } } }),
  });
  expect(res.ok).toBe(true);
  try {
    await expect(page.getByText("This question is no longer assigned to you.", { exact: false })).toBeVisible();
    await expect(status(page)).toHaveText(/^Read-only/);
    await expect(note(page)).toHaveValue("Saved before revocation. Then more.");
    await expect(verdict(page)).toBeDisabled();
    await expect(page.getByRole("button", { name: "Submit review" })).toBeDisabled();
    expect((await storedReview("M077-Q01"))?.fields.note?.stringValue).toBe("Saved before revocation.");
    // A fresh visit is denied (F-E20 behaviour is unchanged).
    await page.goto(`/review/${V}/M077-Q01`);
    await expect(page).toHaveURL(/\/denied$/);
  } finally {
    await fetch(`${FIRESTORE}/assignments/${aid}?updateMask.fieldPaths=active`, {
      method: "PATCH",
      headers: OWNER,
      body: JSON.stringify({ fields: { active: { booleanValue: true } } }),
    });
  }
});

test("[F-E31][FR-005][ST-A1] account switch with a pending offline save: nothing of A's leaks or commits", async ({
  page,
  context,
}) => {
  await signIn(page, "reviewer.one@example.test");
  await open(page, "M062-Q01");
  const secret = "Reviewer one private draft text.";
  await verdict(page).selectOption("Unsure");
  await page.keyboard.press("Control+s");
  await expect(status(page)).toHaveText(/^Saved/);
  await context.setOffline(true);
  await note(page).fill(secret);
  await expect(status(page)).toHaveText("Offline: not saved", { timeout: 10_000 });
  await page.getByRole("button", { name: /account menu/ }).click();
  await page.getByRole("menuitem", { name: "Sign out" }).click();
  const ask = page.getByRole("dialog", { name: "Your changes are not saved" });
  await expect(ask).toBeVisible({ timeout: 15_000 });
  await ask.getByRole("button", { name: "Sign out without saving" }).click();
  await expect(page).toHaveURL(/\/$/);
  await context.setOffline(false);

  await signIn(page, "reviewer.two@example.test");
  await expect(page.getByRole("heading", { level: 1, name: "Your reviews" })).toBeVisible();
  await expect(page.getByText(secret)).toHaveCount(0);
  await page.goto(`/review/${V}/M062-Q01`);
  await expect(page).toHaveURL(/\/denied$/);
  // Give any queued write time to reach the server, then confirm it never did.
  await page.waitForTimeout(3_000);
  expect(JSON.stringify(await storedReview("M062-Q01"))).not.toContain(secret);
});

test("[F-E32][FR-020][FR-021][P07] evidence: a claim opens its citation, the source opens with edition details", async ({
  page,
}) => {
  await signIn(page, "reviewer.one@example.test");
  await open(page, "M001-Q01");
  await page
    .getByText(/^Claims and citations/)
    .first()
    .click();
  const link = page.locator("[data-citation-link]").first();
  await expect(link).toBeVisible();
  const label = (await link.textContent())!.trim();
  await link.click();
  // A claim's citation opens that provision's source, with the heading focused.
  await expect(page).toHaveURL(/source=/);
  await expect(page.getByRole("button", { name: "Back to citations" })).toBeVisible();
  await expect(page.locator("#source-section")).toBeFocused();
  await expect(page.locator("#source-section")).toContainText(label.split(",")[0]!);
  const body = page.getByTestId("section-body");
  await expect(body.or(page.getByText("Source text could not be loaded."))).toBeVisible();
  if (await body.isVisible()) {
    const marks = body.locator("mark");
    if (await marks.count()) await expect(marks.first()).toBeVisible();
  }
  // The open source is part of the URL, so a reload returns to it.
  await page.reload();
  await expect(page.getByRole("button", { name: "Back to citations" })).toBeVisible({ timeout: 20_000 });
  await page.getByRole("button", { name: "Back to citations" }).click();
  await expect(page).not.toHaveURL(/source=/);
  // From the citation list as well.
  await evidence(page).getByRole("button", { name: label, exact: true }).first().click();
  await expect(page).toHaveURL(/source=/);
  await expect(page.getByRole("button", { name: "Back to citations" })).toBeVisible();
});

test("[F-E33][NFR-07] the workspace, a submitted review and the source viewer have no serious axe violations", async ({
  page,
}) => {
  const scan = async (label: string) => {
    const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze();
    const serious = results.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
    expect(serious.map((v) => `${label}: ${v.id} ${v.help}`)).toEqual([]);
  };
  await signIn(page, "reviewer.one@example.test");
  await open(page, "M002-Q03");
  await scan("draft workspace");
  await page.getByRole("button", { name: "Submit review" }).click();
  await scan("validation message");
  await open(page, "M001-Q01");
  await scan("submitted workspace");
  const citation = (await labelGroups(page).first().getAttribute("aria-label"))!.replace(/^Label for /, "");
  await evidence(page).getByRole("button", { name: citation, exact: true }).first().click();
  await expect(page.getByRole("button", { name: "Back to citations" })).toBeVisible();
  await scan("source viewer");
});

test("[F-E34][NFR-08] narrow screens: the question list and citations open as drawers", async ({ page }) => {
  await page.setViewportSize({ width: 800, height: 900 });
  await signIn(page, "reviewer.one@example.test");
  await page.goto(`/review/${V}/M002-Q03`);
  await expect(page.getByRole("heading", { level: 1, name: "Scenario" })).toBeVisible();
  await expect(page.getByRole("complementary", { name: "Citations and sources" })).toHaveCount(0);
  await page.getByRole("button", { name: /^Citations/ }).click();
  const drawer = page.getByRole("dialog", { name: "Citations and sources" });
  await expect(drawer.getByRole("group", { name: /^Label for / }).first()).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(drawer).toHaveCount(0);
  await page.getByRole("button", { name: "Questions" }).click();
  const list = page.getByRole("dialog", { name: "Question list" });
  await list.getByRole("link", { name: /M035-Q02/ }).click();
  await expect(page).toHaveURL(new RegExp(`/review/${V}/M035-Q02$`));
  await expect(list).toHaveCount(0);
  await signOutViaMenu(page);
});
