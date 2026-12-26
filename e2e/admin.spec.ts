import { randomUUID } from "node:crypto";

import { type APIRequestContext, expect, type Page, test } from "@playwright/test";

import {
  createContactMessage,
  createProfessionalUser,
  disconnect,
  getContactMessage,
  getRedirect,
  getUser,
  resetRateLimits,
} from "./support/db";
import { expectNoA11yViolations } from "./a11y";
import { signInNewStaff } from "./support/staff";

test.describe.configure({ mode: "serial" });

const password = `E2e-${randomUUID()}`;
const tag = randomUUID().slice(0, 8);

// Every test signs in new staff; keep the auth rate limits from tripping across the suite.
test.beforeEach(resetRateLimits);
test.afterAll(disconnect);

/** Accept the window.confirm() that guards destructive buttons. */
function acceptConfirms(page: Page) {
  page.on("dialog", (dialog) => void dialog.accept());
}

/** "<status> <location>" without following redirects; the status makes a failure readable. */
async function redirectOf(request: APIRequestContext, path: string): Promise<string> {
  const res = await request.get(path, { maxRedirects: 0 });
  return `${res.status()} ${res.headers().location ?? ""}`;
}

async function typeInEditor(page: Page, label: string, text: string) {
  const editor = page.getByRole("textbox", { name: label });
  await editor.click();
  await editor.pressSequentially(text);
}

test("pages: create, publish, move with automatic redirect", async ({ page, request }) => {
  acceptConfirms(page);
  await signInNewStaff(page, "ADMIN", password);
  await page.goto("/admin/sider?type=STATIC");
  // A page with headings, a table and bold text in the editor.
  await page.getByRole("link", { name: "Informasjonskapsler" }).first().click();
  await expect(page.getByRole("textbox", { name: "Innhold" }).locator("table")).toBeVisible();
  await expectNoA11yViolations(page);
  await page.goto("/admin/sider?type=STATIC");
  await page.getByRole("button", { name: "Ny fast side" }).click();
  await expect(page).toHaveURL(/\/admin\/sider\/[^/?]+$/);

  await expectNoA11yViolations(page);
  const slug = `e2e-side-${tag}`;
  await page.getByLabel("Tittel", { exact: true }).fill(`E2E-side ${tag}`);
  await page.getByLabel("Ingress").fill("En kort ingress til testsiden som er lang nok.");
  await typeInEditor(page, "Innhold", "Dette er brødteksten på testsiden.");
  // Reserved slugs are refused.
  await page.getByLabel("Adresse (slug)").fill("kontakt");
  await page.getByRole("button", { name: "Lagre og publiser" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "reservert" })).toBeVisible();
  await page.getByLabel("Adresse (slug)").fill(slug);
  await page.getByRole("button", { name: "Lagre og publiser" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Siden er publisert" })).toBeVisible();

  const live = await request.get(`/${slug}`);
  expect(live.status()).toBe(200);
  expect(await live.text()).toContain("Dette er brødteksten på testsiden.");

  // Move the page: the old address must redirect to the new one.
  await page.getByLabel("Adresse (slug)").fill(`${slug}-ny`);
  await page.getByRole("button", { name: "Lagre og publiser" }).click();
  // The success message is already showing from the first publish, so wait on the data.
  // Redirects apply at once (D23).
  await expect
    .poll(() => getRedirect(`/${slug}`))
    .toMatchObject({ toPath: `/${slug}-ny`, permanent: true });
  expect((await request.get(`/${slug}-ny`)).status()).toBe(200);

  expect(await redirectOf(request, `/${slug}`)).toMatch(new RegExp(`^308 .*/${slug}-ny$`));

  // Unpublish → gone.
  await page.getByRole("button", { name: "Avpubliser" }).click();
  await expect(page.getByRole("button", { name: "Slett siden" })).toBeVisible();
  expect((await request.get(`/${slug}-ny`)).status()).toBe(404);
});

test("FAQ: category and question appear publicly once published", async ({ page }) => {
  await signInNewStaff(page, "EDITOR", password);
  await page.goto("/admin/faq");
  await expectNoA11yViolations(page);
  const newCategory = page
    .locator("form")
    .filter({ has: page.getByRole("button", { name: "Ny kategori" }) });
  await newCategory.getByLabel("Navn").fill(`E2E-kategori ${tag}`);
  await newCategory.getByLabel("Adresse (slug)").fill(`e2e-${tag}`);
  await newCategory.getByRole("button", { name: "Ny kategori" }).click();
  await expect(page.getByRole("heading", { name: `E2E-kategori ${tag}` })).toBeVisible();

  await page.getByRole("link", { name: "Nytt spørsmål" }).click();
  await expect(page).toHaveURL(/\/admin\/faq\/ny$/);
  const question = `Er dette et E2E-spørsmål ${tag}?`;
  await page.getByLabel("Spørsmål", { exact: true }).fill(question);
  await page.getByLabel("Kategori", { exact: true }).selectOption({ label: `E2E-kategori ${tag}` });
  await typeInEditor(page, "Svar", "Ja, dette svaret er skrevet av testen.");
  await page.getByRole("button", { name: "Lagre" }).click();
  await expect(page).toHaveURL(/\/admin\/faq\/(?!ny)[^/]+$/);

  // Hidden until published.
  await page.goto("/sporsmal-og-svar");
  await expect(page.getByText(question)).toHaveCount(0);
  await page.goBack();
  await page.getByLabel("Publisert (synlig på nettstedet)").check();
  await page.getByRole("button", { name: "Lagre" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Spørsmålet er lagret" })).toBeVisible();
  await page.goto("/sporsmal-og-svar");
  await expect(page.getByText(question)).toBeVisible();
});

test("inbox, spam filter and manual redirects", async ({ page, request }) => {
  acceptConfirms(page);
  await signInNewStaff(page, "ADMIN", password);

  const message = await createContactMessage(`E2E-emne ${tag}`);
  await page.goto("/admin/meldinger");
  await page.getByRole("link", { name: `E2E-emne ${tag}` }).click();
  await expect(page.getByText("Hei, dette er en testmelding fra E2E.")).toBeVisible();
  await page.getByRole("button", { name: /Slett/ }).click();
  await expect(page).toHaveURL(/\/admin\/meldinger$/);
  expect(await getContactMessage(message.id)).toBeNull();

  await page.goto("/admin/spamfilter");
  await page.getByLabel("Ord eller uttrykk").fill(`e2espam${tag}`);
  await page.getByRole("button", { name: "Legg til", exact: true }).click();
  await expect(page.getByText(`e2espam${tag}`)).toBeVisible();

  await page.goto("/admin/viderekoblinger");
  await page.getByLabel("Fra adresse").fill(`/e2e-gammel-${tag}`);
  await page.getByLabel("Til adresse").fill("/kunnskap");
  await page.getByRole("button", { name: "Lagre viderekobling" }).click();
  await expect(page.getByText(`/e2e-gammel-${tag}`)).toBeVisible();
  expect(await redirectOf(request, `/e2e-gammel-${tag}?a=1`)).toMatch(/^308 .*\/kunnskap\?a=1$/);
});

test("settings: announcement shows on the public site", async ({ page }) => {
  await signInNewStaff(page, "ADMIN", password);
  await page.goto("/admin/innstillinger");
  await expectNoA11yViolations(page);
  const text = `E2E-kunngjøring ${tag}`;
  await page.getByLabel("Vis kunngjøringen").check();
  await page.getByLabel(/^Tekst \(/).fill(text);
  await page.getByRole("button", { name: "Lagre innstillinger" }).first().click();
  await expect(
    page.getByRole("status").filter({ hasText: "Innstillingene er lagret" }),
  ).toBeVisible();
  try {
    await page.goto("/");
    await expect(page.getByRole("region", { name: "Kunngjøring" }).getByText(text)).toBeVisible();
  } finally {
    await page.goto("/admin/innstillinger");
    await page.getByLabel("Vis kunngjøringen").uncheck();
    await page.getByLabel(/^Tekst \(/).fill("");
    await page.getByRole("button", { name: "Lagre innstillinger" }).first().click();
    await expect(
      page.getByRole("status").filter({ hasText: "Innstillingene er lagret" }),
    ).toBeVisible();
  }
});

test("users: an admin can change a role; editors cannot open user admin", async ({ page }) => {
  acceptConfirms(page);
  const dentist = await createProfessionalUser(password);
  await signInNewStaff(page, "EDITOR", password);
  expect((await page.goto("/admin/brukere"))?.status()).toBe(403);

  await page.context().clearCookies();
  await signInNewStaff(page, "ADMIN", password);
  await page.goto(`/admin/brukere/${dentist.id}`);
  await page.getByLabel("Rolle").selectOption("EDITOR");
  await page.getByRole("button", { name: "Endre rolle" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Rollen er endret" })).toBeVisible();
  expect((await getUser(dentist.id)).role).toBe("EDITOR");

  await page.goto(`/admin/logg?handling=user.roleChanged&mal=${dentist.id}`);
  await expect(page.getByRole("cell", { name: "user.roleChanged" })).toBeVisible();
  await expectNoA11yViolations(page);
  for (const path of ["/admin/brukere", "/admin/forside", "/admin/kategorier", "/admin"] as const) {
    await page.goto(path);
    await expectNoA11yViolations(page);
  }
});
