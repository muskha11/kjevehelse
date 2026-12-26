import { randomUUID } from "node:crypto";

import { expect, test } from "@playwright/test";

import { expectNoA11yViolations } from "./a11y";
import {
  createProfessionalUser,
  createProfile,
  createSubmittedArticle,
  disconnect,
  getArticle,
  getProfile,
  getUserForDeletionCheck,
  resetRateLimits,
} from "./support/db";
import { signInNewStaff } from "./support/staff";

/** Administrators can do everything themselves (docs/DECISIONS.md D39). */

test.use({ actionTimeout: 15_000 });
test.skip(({ isMobile }) => isMobile, "Desktop only");

const password = `E2e-${randomUUID()}`;

test.beforeAll(resetRateLimits);
test.afterAll(disconnect);

test("an administrator publishes their own article and has a profile", async ({
  page,
  browser,
}) => {
  test.setTimeout(120_000);
  const admin = await signInNewStaff(page, "ADMIN", password);
  const title = `Administratorens artikkel ${Date.now()}`;

  // Start from the admin area. An empty draft cannot be published.
  await page.goto("/admin/artikler");
  await page.getByRole("button", { name: "Ny artikkel" }).click();
  await expect(page).toHaveURL(/\/dashboard\/artikler\/[a-z0-9]+$/);
  await expect(page.getByRole("button", { name: "Publiser nå" })).toBeDisabled();

  await page.goto("/dashboard/artikler");
  await page.getByRole("link", { name: "Fyll ut profilen" }).click();
  await page.getByLabel("Yrke", { exact: true }).selectOption("TANNLEGE");
  await page.getByLabel(/HPR-nummer/).fill("1234567");
  await page.getByLabel("Arbeidssted").fill("Testklinikken");
  await page.getByLabel("Sted", { exact: true }).fill("Oslo");
  await page.getByRole("button", { name: "Lagre profil" }).click();
  await expect(page.getByText("Profilen er lagret.", { exact: true })).toBeVisible();
  // A later change to the credentials does not wait for anyone.
  await page.getByLabel(/^Tittel/).fill("Spesialist i testing");
  await page.getByRole("button", { name: "Lagre profil" }).click();
  await expect
    .poll(async () => (await getProfile(admin.id))?.title, { timeout: 10_000 })
    .toBe("Spesialist i testing");
  expect((await getProfile(admin.id))?.pendingChanges).toBeNull();

  const article = await createSubmittedArticle(admin.id, title, true);
  await page.goto(`/dashboard/artikler/${article.id}`);
  await page.getByRole("button", { name: "Publiser nå" }).click();
  const dialog = page.getByRole("dialog", { name: "Publiser nå" });
  await expect(dialog).toBeVisible();
  await expectNoA11yViolations(page);
  await dialog.getByRole("button", { name: "Publiser nå" }).click();
  await expect(page.getByText("Artikkelen er publisert.")).toBeVisible();

  const stored = await getArticle(article.id);
  expect(stored.status).toBe("PUBLISHED");
  expect(stored.reviewedById).toBe(admin.id);
  const anon = await browser.newPage();
  expect((await anon.goto(`/artikler/${stored.slug}`))?.status()).toBe(200);
  await expect(anon.getByText("Spesialist i testing").first()).toBeVisible();
});

test("an administrator edits, publishes and deletes someone else's work and account", async ({
  page,
  browser,
}) => {
  test.setTimeout(120_000);
  const author = await createProfessionalUser(password);
  const profileSlug = await createProfile(author.id);
  const article = await createSubmittedArticle(author.id, `Innsendt artikkel ${Date.now()}`);
  const other = await createSubmittedArticle(author.id, `Annen artikkel ${Date.now()}`);
  page.on("dialog", (d) => void d.accept());
  await signInNewStaff(page, "ADMIN", password);

  // Take the submitted article out of review, change it and publish it.
  await page.goto(`/admin/artikler/${article.id}`);
  await page.getByRole("link", { name: "Rediger artikkelen" }).click();
  await page.getByRole("button", { name: "Lag ny versjon" }).click();
  const newTitle = `Rettet av administrator ${Date.now()}`;
  await page.getByLabel("Tittel").first().fill(newTitle);
  // The declarations are confirmed again for every version.
  await page.getByLabel(/Jeg har rett til å publisere/).check();
  await page.getByRole("button", { name: "Publiser nå" }).click();
  await page
    .getByRole("dialog", { name: "Publiser nå" })
    .getByRole("button", { name: "Publiser nå" })
    .click();
  await expect(page.getByText("Artikkelen er publisert.")).toBeVisible();
  const slug = (await getArticle(article.id)).slug;
  const anon = await browser.newPage();
  expect((await anon.goto(`/artikler/${slug}`))?.status()).toBe(200);
  await expect(anon.getByRole("heading", { level: 1, name: newTitle })).toBeVisible();

  // Delete a published article.
  await page.goto(`/admin/artikler/${article.id}`);
  await expectNoA11yViolations(page);
  await page.getByRole("button", { name: "Slett artikkelen" }).click();
  await expect(page.getByText("Artikkelen er slettet.")).toBeVisible();
  expect((await anon.goto(`/artikler/${slug}`))?.status()).toBe(404);

  // Edit their profile: live at once.
  await page.goto(`/admin/fagpersoner/${author.id}`);
  await page.getByRole("link", { name: "Rediger profilen" }).click();
  await expectNoA11yViolations(page);
  await page.getByLabel(/^Tittel/).fill("Endret av administrator");
  await page.getByRole("button", { name: "Lagre profil" }).click();
  await expect(page.getByText("Profilen er lagret.", { exact: true })).toBeVisible();
  await anon.goto(`/fagpersoner/${profileSlug}`);
  await expect(anon.getByText("Endret av administrator").first()).toBeVisible();

  // Delete the account: needs the administrator's own password and a typed confirmation.
  await page.goto(`/admin/brukere/${author.id}`);
  await expectNoA11yViolations(page);
  await page.getByLabel("Ditt eget passord").fill("feil-passord-123");
  await page.getByLabel("Skriv SLETT for å bekrefte").fill("SLETT");
  await page.getByRole("button", { name: "Slett kontoen permanent" }).click();
  await expect(page.getByText(/passord.*(feil|riktig)/i).first()).toBeVisible();
  expect((await getUserForDeletionCheck(author.id)).deletedAt).toBeNull();
  await page.getByLabel("Ditt eget passord").fill(password);
  await page.getByLabel("Skriv SLETT for å bekrefte").fill("SLETT");
  await page.getByRole("button", { name: "Slett kontoen permanent" }).click();
  await expect(page.getByText("Kontoen er slettet.")).toBeVisible();
  const erased = await getUserForDeletionCheck(author.id);
  expect(erased.deletedAt).not.toBeNull();
  expect(erased.email).not.toBe(author.email);
  expect((await anon.goto(`/fagpersoner/${profileSlug}`))?.status()).toBe(404);
  await expect(getArticle(other.id)).rejects.toThrow();
});

test("a professional cannot change someone else's profile", async ({ page }) => {
  const me = await createProfessionalUser(password);
  await createProfile(me.id);
  const victim = await createProfessionalUser(password);
  await createProfile(victim.id);
  await page.goto("/logg-inn?neste=/dashboard/profil");
  await page.getByLabel("E-postadresse").fill(me.email);
  await page.getByLabel("Passord", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Logg inn" }).click();
  await expect(page).toHaveURL((url) => url.pathname === "/dashboard/profil");
  // Forge the field that only the admin form has.
  await page.locator('form:has([name="workplace"])').evaluate((form, id) => {
    const input = document.createElement("input");
    input.type = "hidden";
    input.name = "userId";
    input.value = id;
    form.append(input);
  }, victim.id);
  await page.getByLabel("Arbeidssted").fill("Kapret");
  await page.getByRole("button", { name: "Lagre profil" }).click();
  await expect(page.getByText(/gikk galt/i).first()).toBeVisible();
  expect((await getProfile(victim.id))?.workplace).toBe("Testklinikken");
});
