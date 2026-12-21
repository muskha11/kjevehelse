import { randomUUID } from "node:crypto";

import { expect, type Page, test } from "@playwright/test";
import sharp from "sharp";

import { expectNoA11yViolations } from "./a11y";
import { createProfessionalUser, disconnect, resetRateLimits } from "./support/db";

/**
 * Phase 4 exit criterion: an approved dentist composes a full article (text, heading, image with
 * alt text, reference + citation), it autosaves, previews, and can be submitted for review.
 * Needs the media worker (started by playwright.config.ts) and the seeded categories.
 */

test.skip(({ isMobile }) => isMobile, "Desktop only");
test.describe.configure({ mode: "serial" });

const password = `E2e-${randomUUID()}`;
let email = "";

test.beforeAll(async () => {
  await resetRateLimits();
  email = (await createProfessionalUser(password)).email;
});
test.afterAll(disconnect);

async function login(page: Page) {
  await page.goto("/logg-inn?neste=/dashboard/artikler");
  await page.getByLabel("E-postadresse").fill(email);
  await page.getByLabel("Passord", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Logg inn" }).click();
  // Match the path, not the whole URL: the login page itself ends in "?neste=/dashboard/artikler".
  await expect(page).toHaveURL((url) => url.pathname === "/dashboard/artikler");
}

const BODY =
  "Kjevesmerter er vanlig og går ofte over av seg selv. Mange opplever at smertene varierer med stress, søvn og hvor mye de tygger. " +
  "Det finnes enkle tiltak som kan hjelpe, som å hvile kjeven, unngå hard mat i en periode og være oppmerksom på om du presser tennene sammen. ";

test("dentist composes, previews and submits an article", async ({ page }) => {
  test.setTimeout(180_000);
  await login(page);
  await expectNoA11yViolations(page);

  await page.getByRole("button", { name: "Ny artikkel" }).click();
  await expect(page).toHaveURL(/\/dashboard\/artikler\/[a-z0-9]+$/);

  await page.getByLabel("Tittel").fill("Når bør du søke hjelp for kjevesmerter?");
  await page
    .getByLabel("Ingress")
    .fill(
      "De fleste kjevesmerter går over av seg selv, men noen tegn betyr at du bør snakke med tannlege eller lege.",
    );

  const content = page.getByRole("textbox", { name: "Artikkeltekst" });
  await content.click();
  await page.getByLabel("Teksttype").selectOption("h2");
  await page.keyboard.type("Vanlige årsaker");
  await page.keyboard.press("Enter");
  for (let i = 0; i < 4; i++) await page.keyboard.type(BODY);

  // Image: upload through the picker, give it alt text, insert.
  await page.getByRole("button", { name: "Bilde", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Bilde" });
  const png = await sharp({ create: { width: 800, height: 500, channels: 3, background: "#4a9" } })
    .png()
    .toBuffer();
  await dialog
    .locator('input[type="file"]')
    .setInputFiles({ name: "kjeve.png", mimeType: "image/png", buffer: png });
  await expect(dialog.getByRole("button", { name: /kjeve\.png/ })).toHaveAttribute(
    "aria-pressed",
    "true",
    { timeout: 60_000 },
  );
  await dialog.getByRole("button", { name: "Sett inn bilde" }).click();
  await expect(
    dialog.getByText("Skriv alternativ tekst eller merk bildet som dekorativt."),
  ).toBeVisible();
  await dialog
    .getByRole("textbox", { name: "Alternativ tekst" })
    .fill("Illustrasjon av kjeveleddet");
  await dialog.getByRole("button", { name: "Sett inn bilde" }).click();
  await expect(dialog).toBeHidden();
  await expect(page.locator(".editor-media img")).toBeVisible();

  // Reference (manual, so the test needs no network) and a citation in the text.
  await page.getByRole("button", { name: "Fyll ut manuelt" }).click();
  await page.getByLabel("Forfattere").fill("Hansen KM, Berg O");
  await page
    .getByLabel("Tittel", { exact: true })
    .nth(1)
    .fill("[PLASSHOLDER] Testkilde for ende-til-ende-test");
  await page.getByLabel("År").fill("2024");
  await page.getByRole("button", { name: "Legg til kilde" }).click();
  await expect(page.getByText("hansen2024 · Ikke henvist til")).toBeVisible();

  await content.click();
  await page.keyboard.press("End");
  await page.getByRole("button", { name: "Kildehenvisning" }).click();
  await page
    .getByRole("dialog", { name: "Sett inn kildehenvisning" })
    .getByRole("button", { name: /Hansen KM/ })
    .click();
  await expect(page.getByText("hansen2024 · Henvist til én gang")).toBeVisible();

  // Settings and declarations.
  await page.getByLabel("Kategori").selectOption({ index: 1 });
  await page.getByLabel("Interessekonflikter").fill("Ingen");
  await page.getByLabel(/Jeg har rett til å publisere/).check();
  await page.getByLabel(/har gitt skriftlig samtykke/).check();

  await expect(page.getByText("Alt er klart til innsending.")).toBeVisible();
  await expect(page.getByRole("status").filter({ hasText: /^Lagret / })).toBeVisible({
    timeout: 15_000,
  });
  await expectNoA11yViolations(page);

  // Reload: everything came back from the server.
  await page.reload();
  await expect(page.getByLabel("Tittel").first()).toHaveValue(
    "Når bør du søke hjelp for kjevesmerter?",
  );
  await expect(page.locator(".editor-media img")).toBeVisible();
  const editorUrl = page.url();

  // Preview renders like the public page: optimised picture with alt text, numbered reference.
  await page.goto(`${editorUrl}/forhandsvis`);
  await expect(
    page.getByRole("heading", { level: 1, name: "Når bør du søke hjelp for kjevesmerter?" }),
  ).toBeVisible();
  await expect(page.locator("picture source[type='image/avif']")).toHaveCount(1);
  await expect(page.getByRole("img", { name: "Illustrasjon av kjeveleddet" })).toBeVisible();
  await expect(page.locator("#kilde-1")).toContainText("Hansen KM, Berg O");
  await expectNoA11yViolations(page);

  // Submit: the revision locks.
  await page.goto(editorUrl);
  await page.getByRole("button", { name: "Send til vurdering" }).click();
  await page
    .getByRole("dialog", { name: "Send til vurdering" })
    .getByRole("button", { name: "Send til vurdering" })
    .click();
  await expect(page.getByText("Artikkelen er sendt til vurdering.")).toBeVisible();
  await expect(page.getByText(/sendt til vurdering og er låst/)).toBeVisible();
  await page.goto("/dashboard/artikler");
  await expect(page.getByRole("cell", { name: "Sendt til vurdering" })).toBeVisible();
});

test("upload API validates before anything is stored", async ({ page, baseURL }) => {
  await login(page);
  const post = (path: string, data: unknown, origin = baseURL!) =>
    page.request.post(path, { data, headers: { Origin: origin } });

  expect(
    (
      await post("/api/uploads/presign", {
        kind: "IMAGE",
        name: "x.svg",
        size: 100,
        contentType: "image/svg+xml",
      })
    ).status(),
  ).toBe(400);
  const big = await post("/api/uploads/presign", {
    kind: "IMAGE",
    name: "x.jpg",
    size: 500 * 1024 * 1024,
    contentType: "image/jpeg",
  });
  expect(big.status()).toBe(422);
  expect(await big.json()).toEqual({ error: "tooLarge" });
  expect(
    (
      await post(
        "/api/uploads/presign",
        { kind: "IMAGE", name: "x.jpg", size: 10, contentType: "image/jpeg" },
        "https://evil.example",
      )
    ).status(),
  ).toBe(403);
  expect((await post("/api/uploads/complete", { mediaId: "doesnotexist" })).status()).toBe(404);

  // A file that claims to be a JPEG but is HTML is refused when the upload completes.
  const html = Buffer.from("<!doctype html><script>alert(1)</script>".padEnd(200, " "));
  const plan = (await (
    await post("/api/uploads/presign", {
      kind: "IMAGE",
      name: "x.jpg",
      size: html.length,
      contentType: "image/jpeg",
    })
  ).json()) as { mediaId: string; url: string };
  expect(
    (
      await page.request.put(plan.url, { data: html, headers: { "Content-Type": "image/jpeg" } })
    ).ok(),
  ).toBe(true);
  const done = await post("/api/uploads/complete", { mediaId: plan.mediaId });
  expect(done.status()).toBe(422);
  expect(await done.json()).toEqual({ error: "fileType" });

  // The presigned URL is bound to the declared size.
  const plan2 = (await (
    await post("/api/uploads/presign", {
      kind: "IMAGE",
      name: "y.jpg",
      size: 100,
      contentType: "image/jpeg",
    })
  ).json()) as { url: string };
  expect(
    (
      await page.request.put(plan2.url, {
        data: Buffer.alloc(5000),
        headers: { "Content-Type": "image/jpeg" },
      })
    ).ok(),
  ).toBe(false);

  const anon = await page.context().browser()!.newContext();
  expect(
    (
      await anon.request.post(`${baseURL}/api/uploads/presign`, {
        data: {},
        headers: { Origin: baseURL! },
      })
    ).status(),
  ).toBe(401);
  await anon.close();
});
