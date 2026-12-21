import { randomUUID } from "node:crypto";

import { expect, type Page, test } from "@playwright/test";
import sharp from "sharp";

import { expectNoA11yViolations } from "./a11y";
import { createProfessionalUser, disconnect, getProfile, resetRateLimits } from "./support/db";

/** Media library (upload, alt text, delete guard) and the professional's own profile. */

test.skip(({ isMobile }) => isMobile, "Desktop only");
test.describe.configure({ mode: "serial" });

const password = `E2e-${randomUUID()}`;
let user = { id: "", email: "" };
const photoName = `portrett-${Date.now()}.png`;

test.beforeAll(async () => {
  await resetRateLimits();
  user = await createProfessionalUser(password);
});
test.afterAll(disconnect);

async function login(page: Page, next: string) {
  await page.goto(`/logg-inn?neste=${next}`);
  await page.getByLabel("E-postadresse").fill(user.email);
  await page.getByLabel("Passord", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Logg inn" }).click();
  await expect(page).toHaveURL((url) => url.pathname === next);
}

test("media library uploads, edits alt text and deletes", async ({ page }) => {
  test.setTimeout(120_000);
  await login(page, "/dashboard/media");
  await expectNoA11yViolations(page);

  const png = await sharp({ create: { width: 600, height: 600, channels: 3, background: "#c96" } })
    .png()
    .toBuffer();
  const vtt = Buffer.from("WEBVTT\n\n00:00.000 --> 00:02.000\nHei\n");
  await page.locator("#media-upload").setInputFiles([
    { name: photoName, mimeType: "image/png", buffer: png },
    { name: "teksting.vtt", mimeType: "text/vtt", buffer: vtt },
    { name: "notat.txt", mimeType: "text/plain", buffer: Buffer.from("hei") },
  ]);
  await expect(page.getByText("notat.txt – Filtypen er ikke tillatt.")).toBeVisible();
  await expect(page.getByRole("heading", { level: 3, name: photoName })).toBeVisible({
    timeout: 60_000,
  });
  await expect(page.getByRole("heading", { level: 3, name: "teksting.vtt" })).toBeVisible();

  const card = page
    .getByRole("listitem")
    .filter({ has: page.getByRole("heading", { name: photoName }) });
  await card.getByLabel("Standard alternativ tekst").fill("Portrett av tannlegen");
  await card.getByRole("button", { name: "Lagre" }).click();
  await expect(page.getByText("Alternativ teksten er lagret.")).toBeVisible();

  const vttCard = page
    .getByRole("listitem")
    .filter({ has: page.getByRole("heading", { name: "teksting.vtt" }) });
  await vttCard.getByRole("button", { name: /^Slett/ }).click();
  await page.getByRole("dialog", { name: "Slett" }).getByRole("button", { name: "Slett" }).click();
  await expect(page.getByText("Filen er slettet.")).toBeVisible();
  await expect(page.getByRole("heading", { level: 3, name: "teksting.vtt" })).toHaveCount(0);
  await expectNoA11yViolations(page);
});

test("profile saves open fields at once and holds credential changes for approval", async ({
  page,
}) => {
  await login(page, "/dashboard/profil");
  await expectNoA11yViolations(page);

  await page.getByLabel("Arbeidssted").fill("Testklinikken");
  await page.getByLabel("Sted", { exact: true }).fill("Trondheim");
  await page
    .getByLabel("Om meg")
    .fill("Jeg jobber med kjeveleddsplager.\n\nJeg tar imot nye pasienter.");
  await page.getByLabel("HPR-nummer").fill("1234567");
  await page.getByLabel("Nettside").fill("ikke-en-adresse");
  await page.getByRole("button", { name: "Lagre profil" }).click();
  await expect(
    page.getByText("Skriv en fullstendig adresse som begynner med https://").first(),
  ).toBeVisible();

  await page.getByLabel("Nettside").fill("https://example.test");
  await page.getByRole("button", { name: "Velg eller last opp bilde" }).click();
  await page.getByRole("dialog").getByRole("button", { name: photoName }).click();
  await page.getByRole("button", { name: "Lagre profil" }).click();
  await expect(page.getByText("Profilen er lagret.")).toBeVisible();

  // Approved user: a changed title waits for an administrator.
  await page.getByLabel(/^Tittel/).fill("Spesialist i oral protetikk");
  await page.getByRole("button", { name: "Lagre profil" }).click();
  await expect(page.getByText(/vises når en administrator har godkjent dem/)).toBeVisible();
  const profile = await getProfile(user.id);
  expect(profile?.city).toBe("Trondheim");
  expect(profile?.title).not.toBe("Spesialist i oral protetikk");
  expect(profile?.pendingChanges).toMatchObject({ title: "Spesialist i oral protetikk" });
  expect(profile?.reviewState).toBe("CHANGES_PENDING");

  // The photo is now in use and cannot be deleted from the library.
  await page.goto("/dashboard/media");
  const card = page
    .getByRole("listitem")
    .filter({ has: page.getByRole("heading", { name: photoName }) });
  await card.getByRole("button", { name: /^Slett/ }).click();
  await page.getByRole("dialog", { name: "Slett" }).getByRole("button", { name: "Slett" }).click();
  await expect(page.getByText("Filen er i bruk og kan ikke slettes.")).toBeVisible();
});
