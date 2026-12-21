import { expect, test } from "@playwright/test";

import { expectNoA11yViolations } from "./a11y";
import { createStaffUser, disconnect, resetRateLimits } from "./support/db";
import { firstLink, waitForEmail } from "./support/mailpit";
import { totp } from "./support/totp";

/**
 * Full Phase 2 flow: a professional registers, verifies their email, an administrator
 * (forced through 2FA enrolment on first visit to /admin) approves them, and the
 * professional can then sign in as an approved DENTIST.
 */
test.describe.configure({ mode: "serial" });
test.skip(({ isMobile }) => isMobile, "Flow runs once, on desktop");

const password = "Riktig-hest-batteri-42";

test.beforeAll(resetRateLimits);
test.afterAll(disconnect);

test("register → verify → admin approves with 2FA", async ({ page, browser }) => {
  test.setTimeout(90_000);
  const stamp = Date.now();
  const proEmail = `e2e-pro-${stamp}@example.test`;
  const proName = `Kari Testlege ${stamp}`;

  // 1. Registration
  await page.goto("/registrer");
  await expect(
    page.getByRole("heading", { level: 1, name: "Registrer deg som fagperson" }),
  ).toBeVisible();
  await expectNoA11yViolations(page);
  await page.locator('[name="name"]').fill(proName);
  await page.locator('[name="email"]').fill(proEmail);
  await page.locator('[name="password"]').fill(password);
  await page.locator('[name="passwordConfirm"]').fill(password);
  await page.locator('[name="profession"]').selectOption("TANNLEGE");
  await page.locator('[name="hprNumber"]').fill("1234567");
  await page.locator('[name="workplace"]').fill("Testklinikken");
  await page.locator('[name="city"]').fill("Bergen");
  await page.locator('[name="terms"]').check();
  // Cloudflare's always-pass test key resolves the widget without interaction.
  await expect(page.locator('[name="cf-turnstile-response"]')).not.toHaveValue("", {
    timeout: 15_000,
  });
  await page.getByRole("button", { name: "Registrer meg" }).click();
  await expect(page).toHaveURL(/\/bekreft-epost/);

  // 2. Unverified users cannot sign in yet
  await page.goto("/logg-inn");
  await page.locator('[name="email"]').fill(proEmail);
  await page.locator('[name="password"]').fill(password);
  await page.getByRole("button", { name: "Logg inn" }).click();
  await expect(page.getByRole("alert")).toBeVisible();
  await expect(page).toHaveURL(/\/logg-inn/);

  // 3. Email verification
  const verifyHtml = await waitForEmail(proEmail, "Bekreft e-postadressen");
  await page.goto(firstLink(verifyHtml, "/verify-email"));
  await expect(page).toHaveURL(/\/logg-inn\?verifisert=1/);

  // 4. Pending professional signs in and sees the waiting state; /admin is forbidden
  await page.locator('[name="email"]').fill(proEmail);
  await page.locator('[name="password"]').fill(password);
  await page.getByRole("button", { name: "Logg inn" }).click();
  await expect(page).toHaveURL(/\/dashboard/);
  await expect(page.getByText("Kontoen din venter på godkjenning")).toBeVisible();
  await expectNoA11yViolations(page);
  const forbidden = await page.goto("/admin");
  expect(forbidden?.status()).toBe(403);

  // 5. Admin signs in, is sent to 2FA enrolment, and enrols
  const admin = await createStaffUser("ADMIN", password);
  const adminContext = await browser.newContext();
  const a = await adminContext.newPage();
  await a.goto("/logg-inn?neste=/admin");
  await a.locator('[name="email"]').fill(admin.email);
  await a.locator('[name="password"]').fill(password);
  await a.getByRole("button", { name: "Logg inn" }).click();
  await expect(a).toHaveURL(/\/dashboard\/konto\?krav=2fa/);
  await expectNoA11yViolations(a);
  await a.getByLabel("Nåværende passord").first().fill(password);
  await a.getByRole("button", { name: "Slå på tofaktorinnlogging" }).click();
  const secret = (await a.getByTestId("totp-secret").textContent())?.trim() ?? "";
  expect(secret).toMatch(/^[A-Z2-7]+=*$/);
  await expect(a.getByTestId("backup-codes").locator("li")).toHaveCount(10);
  await a.getByLabel("Skriv inn koden fra appen for å fullføre").fill(totp(secret));
  await a.getByRole("button", { name: "Aktiver" }).click();
  await expect(a).toHaveURL(/\/dashboard\/konto\?endret=tofaktor-pa/);
  await expect(a.getByRole("status")).toContainText("Tofaktorinnlogging er slått på");

  // 6. Approve the professional
  await a.goto("/admin/fagpersoner?status=PENDING");
  await expectNoA11yViolations(a);
  await a.getByRole("link", { name: proName }).click();
  await expect(a.getByRole("heading", { level: 1, name: proName })).toBeVisible();
  await expectNoA11yViolations(a);
  await a.getByRole("button", { name: "Godkjenn" }).click();
  await expect(a.getByText("Fagpersonen er godkjent")).toBeVisible();
  await waitForEmail(proEmail, "Kontoen din er godkjent");

  // 7. The approval is in the audit log shown on the overview
  await a.goto("/admin");
  await expect(a.getByText("professional.approved").first()).toBeVisible();
  await adminContext.close();

  // 8. Professional now sees the approved state
  await page.goto("/dashboard");
  await expect(page.getByText("Kontoen din er godkjent. Du kan publisere")).toBeVisible();
  // …and the in-app notification created by the approval
  await expect(page.getByText("Kontoen din er godkjent.", { exact: true })).toBeVisible();
});
