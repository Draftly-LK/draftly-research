// Helpers for driving the Firebase Auth emulator's simulated Google sign-in (not real OAuth).
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { expect, type Page } from "@playwright/test";

const FIRESTORE = `http://${process.env.FIRESTORE_EMULATOR_HOST ?? "127.0.0.1:8080"}/v1/projects/demo-draftly-portal/databases/(default)/documents`;

/** Sign in through the emulator's Google widget, choosing (or adding) the given account. */
export async function signIn(page: Page, email: string) {
  if (!page.url().includes("/sign-in")) await page.goto("/sign-in");
  const popupPromise = page.waitForEvent("popup");
  await page.getByRole("button", { name: "Continue with Google" }).click();
  const popup = await popupPromise;
  await popup.waitForLoadState("domcontentloaded");
  const existing = popup.getByText(email, { exact: true });
  if (await existing.isVisible({ timeout: 3_000 }).catch(() => false)) {
    await existing.click();
  } else {
    await popup.locator("#add-account-button").click();
    await popup.locator("#email-input").fill(email);
    await popup.locator("#sign-in").click();
  }
  await popup.waitForEvent("close", { timeout: 15_000 });
}

/** Rules-bypassing write through the emulator REST API (`Bearer owner`), standing in for an admin. */
export async function setUserFields(email: string, fields: Record<string, string>) {
  const query = await fetch(`${FIRESTORE}:runQuery`, {
    method: "POST",
    headers: { Authorization: "Bearer owner", "Content-Type": "application/json" },
    body: JSON.stringify({
      structuredQuery: {
        from: [{ collectionId: "users" }],
        where: { fieldFilter: { field: { fieldPath: "email" }, op: "EQUAL", value: { stringValue: email } } },
      },
    }),
  });
  const [hit] = (await query.json()) as Array<{ document?: { name: string } }>;
  if (!hit?.document) throw new Error(`no users document for ${email}`);
  const mask = Object.keys(fields)
    .map((f) => `updateMask.fieldPaths=${f}`)
    .join("&");
  const body = { fields: Object.fromEntries(Object.entries(fields).map(([k, v]) => [k, { stringValue: v }])) };
  const res = await fetch(`http://${process.env.FIRESTORE_EMULATOR_HOST}/v1/${hit.document.name}?${mask}`, {
    method: "PATCH",
    headers: { Authorization: "Bearer owner", "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  expect(res.ok).toBe(true);
}

/** Run the operator CLI against the emulators. */
export function ops(...args: string[]) {
  const cli = fileURLToPath(new URL("../../scripts/src/cli.ts", import.meta.url));
  return execFileSync(process.execPath, [cli, ...args, "--project", "demo-draftly-portal"], { encoding: "utf8" });
}

export async function signOutViaMenu(page: Page) {
  // Below 1024 px the account menu is in the navigation drawer (decided from the viewport, not from
  // what is on screen, which may still be catching up with a resize).
  if ((page.viewportSize()?.width ?? 1280) < 1024) {
    const drawer = page.getByRole("dialog", { name: "Navigation" });
    if (!(await drawer.isVisible())) await page.getByRole("button", { name: "Open navigation" }).click();
  }
  await page.getByRole("button", { name: /account menu/ }).click();
  await page.getByRole("menuitem", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/$/);
}
