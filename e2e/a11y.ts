import AxeBuilder from "@axe-core/playwright";
import { expect, type Page } from "@playwright/test";

/**
 * Fails the test on any WCAG 2.0/2.1/2.2 A or AA violation, then checks text contrast once more in
 * the opposite colour scheme, so no page is only ever tested in light mode.
 */
export async function expectNoA11yViolations(page: Page): Promise<void> {
  const summary = await scan(page, (axe) =>
    axe.withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]),
  );
  const scheme = await page.evaluate(() =>
    matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light",
  );
  const other = scheme === "dark" ? "light" : "dark";
  await page.emulateMedia({ colorScheme: other });
  const contrast = await scan(page, (axe) => axe.withRules("color-contrast"));
  await page.emulateMedia({ colorScheme: scheme });
  expect([...summary, ...contrast.map((line) => `(${other}) ${line}`)]).toEqual([]);
}

async function scan(page: Page, configure: (axe: AxeBuilder) => AxeBuilder): Promise<string[]> {
  // Let transitions finish first: axe measures contrast at the current opacity, so text caught
  // mid-fade (e.g. a stacked toast fading out) reports a contrast failure no user ever sees.
  await page.waitForFunction(() =>
    document
      .getAnimations()
      .every((a) => a.playState !== "running" || a.effect?.getTiming().iterations === Infinity),
  );
  const results = await configure(new AxeBuilder({ page })).analyze();
  // Name the offending elements so a failure is actionable without re-running locally.
  return results.violations.map(
    (v) => `${v.id}: ${v.help} → ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`,
  );
}
