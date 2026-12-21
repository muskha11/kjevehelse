import { expect, type Page } from "@playwright/test";

import { createStaffUser } from "./db";
import { totp } from "./totp";

/**
 * Creates a staff user and signs in on `page`, enrolling in 2FA on the way (staff cannot use
 * the admin panel without it). The page ends signed in.
 */
export async function signInNewStaff(page: Page, role: "ADMIN" | "EDITOR", password: string) {
  const user = await createStaffUser(role, password);
  await page.goto("/logg-inn?neste=/admin");
  await page.locator('[name="email"]').fill(user.email);
  await page.locator('[name="password"]').fill(password);
  await page.getByRole("button", { name: "Logg inn" }).click();
  await expect(page).toHaveURL(/\/dashboard\/konto\?krav=2fa/);
  await page.getByLabel("Nåværende passord").first().fill(password);
  await page.getByRole("button", { name: "Slå på tofaktorinnlogging" }).click();
  const secret = (await page.getByTestId("totp-secret").textContent())?.trim() ?? "";
  await page.getByLabel("Skriv inn koden fra appen for å fullføre").fill(totp(secret));
  await page.getByRole("button", { name: "Aktiver" }).click();
  await expect(page).toHaveURL(/\/dashboard\/konto\?endret=tofaktor-pa/);
  return user;
}
