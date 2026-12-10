// F-E17 to F-E23: reviewer dashboard over the imported research dataset (Phase 06), through the
// real UI, the emulator's simulated Google sign-in and the Firestore emulator with the real rules.
// Demo data: scripts/src/demo.ts (reviewer one: 10 active, 1 revoked, 3 submitted, 2 drafts).
import { shortVersion } from "../src/lib/format";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { signIn, signOutViaMenu } from "./helpers";

test.describe.configure({ mode: "serial" });

const REPO = fileURLToPath(new URL("../../../../", import.meta.url));
const V = "sqa1-46b358e129bd-f119236b806f-g1";
const FIRESTORE = `http://${process.env.FIRESTORE_EMULATOR_HOST ?? "127.0.0.1:8080"}/v1/projects/demo-draftly-portal/databases/(default)/documents`;
const drafts = readFileSync(join(REPO, "qa/data/qa/proposed-gold.jsonl"), "utf8")
  .split("\n")
  .filter((l) => l.trim())
  .map((l) => JSON.parse(l) as { benchmark_question_id: string; block_reason: string | null });
/** Question ID at a legacy position (the order build.py writes). */
const qid = (position: number) => drafts[position]!.benchmark_question_id;

/** Choose a status in the "Show" filter (a select; the same words also appear in row badges). */
const showStatus = (page: Page, name: string) => page.getByLabel("Show", { exact: true }).selectOption({ label: name });
const rows = (page: Page) =>
  page
    .getByRole("table")
    .getByRole("row")
    .filter({ has: page.getByRole("rowheader") });

test("[F-E17][FR-010][FR-011][P05-1 to P05-3] reviewer one sees their own queue, progress and statuses", async ({
  page,
}) => {
  await signIn(page, "reviewer.one@example.test");
  await expect(page.getByText("3 / 10 submitted")).toBeVisible();
  await expect(
    page.getByRole("img", { name: "3 of 10 submitted (30%), 2 drafts (20%), 5 not started (50%)" }),
  ).toBeVisible();
  await expect(rows(page)).toHaveCount(10);
  await expect(page.getByTitle(V)).toHaveText(shortVersion(V));
  // Revoked (position 130) and other reviewers' questions are not listed.
  await expect(page.getByRole("link", { name: qid(130), exact: true })).toHaveCount(0);
  await expect(page.getByRole("link", { name: qid(101), exact: true })).toHaveCount(0);
  const first = rows(page).filter({ has: page.getByRole("link", { name: qid(0), exact: true }) });
  // Each row has a column badge (from sm) and a phone badge under the question; one is visible.
  await expect(first.getByText("Submitted").filter({ visible: true })).toHaveCount(1);
  await expect(first.getByText(/Draw up the pedigree/)).toBeVisible();
});

test("[F-E18][P05-5][FR-010] filter and search are kept in the URL and survive a reload", async ({ page }) => {
  await signIn(page, "reviewer.one@example.test");
  await expect(rows(page)).toHaveCount(10);
  await showStatus(page, "Draft");
  await expect(page).toHaveURL(/status=draft/);
  await expect(rows(page)).toHaveCount(2);
  await page.reload();
  await expect(rows(page)).toHaveCount(2);
  await showStatus(page, "All");
  await page.getByRole("searchbox", { name: "Find a question" }).fill(qid(20).toLowerCase());
  await expect(rows(page)).toHaveCount(1);
  await page.getByRole("searchbox", { name: "Find a question" }).fill("pedigree");
  await expect(rows(page)).toHaveCount(1);
});

test("[F-E19][FR-012][FR-016][P05-4] opening a question shows it in the workspace; Continue then resumes it", async ({
  page,
}) => {
  await signIn(page, "reviewer.one@example.test");
  await expect(rows(page)).toHaveCount(10);
  const target = qid(120); // not started
  await page.getByRole("link", { name: target, exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`/review/${V}/${target}$`));
  await expect(page.getByRole("heading", { level: 1, name: "Scenario" })).toBeVisible();
  await expect(page.getByText(`${target} ·`, { exact: false })).toBeVisible();
  await expect(page.getByTestId("save-status")).toBeVisible();
  await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Reviews" }).click();
  const continueCard = page.locator("section", { has: page.getByRole("heading", { name: "Continue" }) });
  await expect(continueCard).toContainText(target);
  await expect(continueCard.getByRole("link", { name: /Start review/ })).toHaveAttribute(
    "href",
    `/review/${V}/${target}`,
  );
});

test("[F-E20][ST-A4][FR-010] direct URLs to unassigned or revoked questions are denied", async ({ page }) => {
  await signIn(page, "reviewer.one@example.test");
  await expect(rows(page)).toHaveCount(10);
  for (const position of [101, 130]) {
    await page.goto(`/review/${V}/${qid(position)}`);
    await expect(page).toHaveURL(/\/denied$/);
    await expect(page.getByRole("heading", { name: "You don't have access to this page" })).toBeVisible();
  }
});

test("[F-E21][FR-025] the client never requests agent notes, and no restricted text is in the built assets", async ({
  page,
}) => {
  const requests: string[] = [];
  page.on("request", (r) => requests.push(`${r.url()}\n${r.postData() ?? ""}`));
  await signIn(page, "reviewer.one@example.test");
  await expect(rows(page)).toHaveCount(10);
  await page.getByRole("link", { name: qid(0), exact: true }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Scenario" })).toBeVisible();
  await expect(page.getByText(`${qid(0)} ·`, { exact: false })).toBeVisible();
  expect(requests.some((r) => r.includes("/datasets/") || r.includes("datasets%2F"))).toBe(true);
  expect(requests.filter((r) => r.includes("agentNotes"))).toEqual([]);

  const dist = fileURLToPath(new URL("../dist", import.meta.url));
  const files = (dir: string): string[] =>
    readdirSync(dir).flatMap((f) => (statSync(join(dir, f)).isDirectory() ? files(join(dir, f)) : [join(dir, f)]));
  const assets = files(dist)
    .filter((f) => /\.(js|css|html|json|txt|map)$/.test(f))
    .map((f) => readFileSync(f, "utf8"))
    .join("\n");
  const blockers = drafts.map((d) => d.block_reason).filter((b): b is string => !!b && b.length > 40);
  expect(blockers.length).toBe(95);
  expect(blockers.filter((b) => assets.includes(b.slice(0, 60)))).toEqual([]);
});

test("[F-E22][FR-005][FR-010] after an account switch the second reviewer sees only their own queue", async ({
  page,
}) => {
  await signIn(page, "reviewer.one@example.test");
  await expect(rows(page)).toHaveCount(10);
  await signOutViaMenu(page);
  await signIn(page, "reviewer.two@example.test");
  await expect(page.getByText("0 / 6 submitted")).toBeVisible();
  await expect(rows(page)).toHaveCount(6);
  for (const onlyOne of [0, 20, 120]) {
    await expect(page.getByRole("link", { name: qid(onlyOne), exact: true })).toHaveCount(0);
  }
});

test("[F-E23][FR-040][FR-010] a new assignment appears without reloading", async ({ page }) => {
  await signIn(page, "reviewer.two@example.test");
  await expect(rows(page)).toHaveCount(6);
  const question = qid(60);
  const aid = `${V}__${question}__demo-reviewer-2`;
  const citationIds = await fetch(`${FIRESTORE}/datasets/${V}/questions/${question}`, {
    headers: { Authorization: "Bearer owner" },
  })
    .then((r) => r.json() as Promise<{ fields: { citationIds: { arrayValue: { values?: unknown[] } } } }>)
    .then((d) => d.fields.citationIds.arrayValue.values ?? []);
  const put = await fetch(`${FIRESTORE}/assignments/${aid}`, {
    method: "PATCH",
    headers: { Authorization: "Bearer owner", "Content-Type": "application/json" },
    body: JSON.stringify({
      fields: {
        uid: { stringValue: "demo-reviewer-2" },
        datasetVersion: { stringValue: V },
        questionId: { stringValue: question },
        guidelineVersion: { stringValue: "1" },
        citationIds: { arrayValue: { values: citationIds } },
        active: { booleanValue: true },
        assignedBy: { stringValue: "demo-admin" },
        assignedAt: { timestampValue: new Date().toISOString() },
      },
    }),
  });
  expect(put.ok).toBe(true);
  try {
    await expect(rows(page)).toHaveCount(7);
    await expect(page.getByText("0 / 7 submitted")).toBeVisible();
  } finally {
    await fetch(`${FIRESTORE}/assignments/${aid}`, { method: "DELETE", headers: { Authorization: "Bearer owner" } });
  }
  await expect(rows(page)).toHaveCount(6);
});

test("[F-E24][NFR-07] the populated dashboard and the question page have no serious axe violations", async ({
  page,
}) => {
  const scan = async (label: string) => {
    const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze();
    const serious = results.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
    expect(serious.map((v) => `${label}: ${v.id} ${v.help}`)).toEqual([]);
  };
  await signIn(page, "reviewer.one@example.test");
  await expect(rows(page)).toHaveCount(10);
  await expect(page.getByText(/Draw up the pedigree/)).toBeVisible();
  await scan("dashboard");
  await showStatus(page, "Submitted");
  await scan("dashboard filtered");
  await page.goto(`/review/${V}/${qid(5)}`);
  await expect(page.getByRole("heading", { level: 1, name: "Scenario" })).toBeVisible();
  await expect(page.getByText(`${qid(5)} ·`, { exact: false })).toBeVisible();
  await scan("question");
});
