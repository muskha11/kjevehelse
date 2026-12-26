import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";

import { expect, test } from "@playwright/test";

import {
  createOldRegistration,
  createProfessionalUser,
  createSubmittedArticle,
  disconnect,
  getUserForDeletionCheck,
  resetRateLimits,
  runRegistrationRetention,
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

test("rejected and unconfirmed registrations are deleted after the retention time", async () => {
  // A cutoff far in the past, so no other data in the database is affected.
  const cutoff = new Date("2001-01-01");
  const before = new Date("2000-01-01");
  const after = new Date("2002-01-01");
  const old = { createdAt: before, updatedAt: before };

  const rejected = await createOldRegistration({ status: "REJECTED", emailVerified: true, ...old });
  await createSubmittedArticle(rejected.id, `${title} avvist`);
  const unconfirmed = await createOldRegistration({
    status: "PENDING",
    emailVerified: false,
    ...old,
  });
  const kept = await Promise.all([
    // Rejected recently, although registered long ago.
    createOldRegistration({
      status: "REJECTED",
      emailVerified: true,
      createdAt: before,
      updatedAt: after,
    }),
    createOldRegistration({
      status: "PENDING",
      emailVerified: false,
      createdAt: after,
      updatedAt: after,
    }),
    // Confirmed and waiting for an administrator.
    createOldRegistration({ status: "PENDING", emailVerified: true, ...old }),
    createOldRegistration({ status: "APPROVED", emailVerified: true, ...old }),
  ]);

  expect(await runRegistrationRetention(cutoff)).toBe(2);

  for (const user of [rejected, unconfirmed]) {
    const row = await getUserForDeletionCheck(user.id);
    expect(row).toMatchObject({ name: "Slettet bruker", articles: 0, profile: 0 });
    expect(row.email).not.toBe(user.email);
    expect(row.deletedAt).not.toBeNull();
  }
  for (const user of kept) {
    expect(await getUserForDeletionCheck(user.id)).toMatchObject({
      email: user.email,
      profile: 1,
      deletedAt: null,
    });
  }
  expect(await runRegistrationRetention(cutoff)).toBe(0);
});
