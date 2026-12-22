import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";

import { expect, test } from "@playwright/test";

import {
  createProfessionalUser,
  createSubmittedArticle,
  disconnect,
  getUserForDeletionCheck,
  resetRateLimits,
} from "./support/db";

test.describe.configure({ mode: "serial" });
test.skip(({ isMobile }) => isMobile, "Flow runs once, on desktop");

const password = `E2e-${randomUUID()}`;
const title = `GDPR-testartikkel ${Date.now()}`;

test.beforeAll(resetRateLimits);
test.afterAll(disconnect);

test("a professional can export their data and delete the account", async ({ page }) => {
  const user = await createProfessionalUser(password);
  await createSubmittedArticle(user.id, title);

  await page.goto("/logg-inn?neste=/dashboard/konto");
  await page.getByLabel("E-postadresse").fill(user.email);
  await page.getByLabel("Passord", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Logg inn" }).click();
  await expect(page).toHaveURL(/\/dashboard\/konto$/);

  // Export: a JSON download with the account, profile and article revisions.
  const download = page.waitForEvent("download");
  await page.getByRole("link", { name: "Last ned mine data" }).click();
  const file = await (await download).path();
  const data = JSON.parse(await readFile(file, "utf8")) as {
    account: { email: string; articles: { revisions: { title: string }[] }[] };
  };
  expect(data.account.email).toBe(user.email);
  expect(data.account.articles[0]?.revisions[0]?.title).toBe(title);
  expect(JSON.stringify(data)).not.toMatch(/argon2|\$2[aby]\$/);

  // Deletion needs the password and the confirmation word.
  const deleteForm = page
    .locator("form")
    .filter({ has: page.getByRole("button", { name: "Slett kontoen permanent" }) });
  await deleteForm.getByLabel("Passord").fill("feil-passord-123");
  await deleteForm.getByLabel("Skriv SLETT for å bekrefte").fill("slett");
  await deleteForm.getByRole("button", { name: "Slett kontoen permanent" }).click();
  await expect(
    page.getByRole("alert").filter({ hasText: "SLETT med store bokstaver" }),
  ).toBeVisible();
  await deleteForm.getByLabel("Skriv SLETT for å bekrefte").fill("SLETT");
  await deleteForm.getByLabel("Passord").fill("feil-passord-123");
  await deleteForm.getByRole("button", { name: "Slett kontoen permanent" }).click();
  await expect(page.getByRole("alert").filter({ hasText: /passord/i })).toBeVisible();

  await deleteForm.getByLabel("Passord").fill(password);
  await deleteForm.getByLabel("Skriv SLETT for å bekrefte").fill("SLETT");
  await deleteForm.getByRole("button", { name: "Slett kontoen permanent" }).click();
  await expect(page).toHaveURL(/\/konto-slettet$/);
  await expect(page.getByRole("heading", { name: "Kontoen er slettet" })).toBeVisible();

  const after = await getUserForDeletionCheck(user.id);
  expect(after).toMatchObject({ name: "Slettet bruker", articles: 0, profile: 0, sessions: 0 });
  expect(after.email).not.toBe(user.email);
  expect(after.deletedAt).not.toBeNull();

  // The old credentials no longer work.
  await page.goto("/logg-inn");
  await page.getByLabel("E-postadresse").fill(user.email);
  await page.getByLabel("Passord", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Logg inn" }).click();
  await expect(page).toHaveURL(/\/logg-inn/);
  await expect(page.getByRole("alert").first()).toBeVisible();
});
