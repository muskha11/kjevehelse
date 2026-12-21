import { expect, test } from "@playwright/test";

import { expectNoA11yViolations } from "./a11y";

test.describe("site shell", () => {
  test("homepage renders in Norwegian with landmarks and no a11y violations", async ({ page }) => {
    await page.goto("/");
    await expect(page.locator("html")).toHaveAttribute("lang", "nb");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(page.getByRole("banner")).toBeVisible();
    await expect(page.getByRole("main")).toBeVisible();
    await expect(page.getByRole("contentinfo")).toBeVisible();
    await expectNoA11yViolations(page);
  });

  test("skip link moves focus to main content", async ({ page }) => {
    await page.goto("/");
    await page.keyboard.press("Tab");
    const skip = page.getByRole("link", { name: "Hopp til hovedinnhold" });
    await expect(skip).toBeFocused();
    await skip.press("Enter");
    await expect(page).toHaveURL(/#hovedinnhold$/);
  });

  test("sends a nonce-based Content-Security-Policy", async ({ page }) => {
    const response = await page.goto("/");
    const csp = response?.headers()["content-security-policy"] ?? "";
    expect(csp).toMatch(/script-src 'self' 'nonce-[A-Za-z0-9+/=]+' 'strict-dynamic'/);
    expect(response?.headers()["x-content-type-options"]).toBe("nosniff");
  });

  test("health endpoint reports ok", async ({ request }) => {
    const res = await request.get("/api/health");
    expect(res.ok()).toBe(true);
    expect(await res.json()).toEqual({ status: "ok" });
  });

  test("unknown pages return a Norwegian 404", async ({ page }) => {
    const response = await page.goto("/denne-siden-finnes-ikke");
    expect(response?.status()).toBe(404);
    await expect(page.getByRole("heading", { name: "Fant ikke siden" })).toBeVisible();
  });
});
