import AxeBuilder from "@axe-core/playwright";
import { expect, type Page } from "@playwright/test";

/** Fails the test on any WCAG 2.0/2.1/2.2 A or AA violation. */
export async function expectNoA11yViolations(page: Page): Promise<void> {
  // Let transitions finish first: axe measures contrast at the current opacity, so text caught
  // mid-fade (e.g. a stacked toast fading out) reports a contrast failure no user ever sees.
  await page.waitForFunction(() =>
    document
      .getAnimations()
      .every((a) => a.playState !== "running" || a.effect?.getTiming().iterations === Infinity),
  );
  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .analyze();
  // Name the offending elements so a failure is actionable without re-running locally.
  const summary = results.violations.map(
    (v) => `${v.id}: ${v.help} → ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`,
  );
  expect(summary).toEqual([]);
}
