import { expect, test } from "@playwright/test";

import { expectNoA11yViolations } from "./a11y";
import { disconnect, resetRateLimits } from "./support/db";

/**
 * Phase 3: every public template renders, is axe-clean (desktop and mobile), and the main
 * interactions work. Relies on `npm run db:seed -- --demo` (published pages, FAQ, demo articles).
 */

test.beforeAll(resetRateLimits);
test.afterAll(disconnect);

const TEMPLATES: { name: string; path: string; h1: string | RegExp }[] = [
  { name: "knowledge index", path: "/kunnskap", h1: "Kunnskapssenter" },
  { name: "topic page", path: "/kunnskap/symptomer", h1: "Symptomer" },
  { name: "article list", path: "/artikler", h1: "Artikler" },
  { name: "article", path: "/artikler/klikking-i-kjeven", h1: /Klikking i kjeven/ },
  { name: "category", path: "/kategori/behandling", h1: "Behandling" },
  { name: "tag", path: "/emne/klikking", h1: "Klikking" },
  { name: "directory", path: "/fagpersoner", h1: "Fagpersoner" },
  { name: "profile", path: "/fagpersoner/demo-tannlege", h1: "Demo Tannlege" },
  { name: "faq", path: "/sporsmal-og-svar", h1: "Spørsmål og svar" },
  { name: "search", path: "/sok?q=klikking", h1: "Søk" },
  { name: "static page", path: "/om-oss", h1: /Om/ },
  { name: "contact", path: "/kontakt", h1: "Kontakt oss" },
];

for (const tpl of TEMPLATES) {
  test(`${tpl.name} renders and has no a11y violations`, async ({ page }) => {
    const res = await page.goto(tpl.path);
    expect(res?.status()).toBe(200);
    await expect(page.getByRole("heading", { level: 1, name: tpl.h1 })).toBeVisible();
    await expectNoA11yViolations(page);
  });
}

test.describe("dark theme", () => {
  test.use({ colorScheme: "dark" });
  for (const path of [
    "/",
    "/kunnskap/symptomer",
    "/artikler/klikking-i-kjeven",
    "/sok?q=klikking",
    "/kontakt",
  ]) {
    test(`${path} has no a11y violations in dark mode`, async ({ page }) => {
      await page.goto(path);
      await expectNoA11yViolations(page);
    });
  }
});

test.describe("interactions", () => {
  test.skip(({ isMobile }) => isMobile, "Desktop only");

  test("every JSON-LD block is one object with a top-level @context", async ({ page }) => {
    for (const path of ["/", "/artikler", "/artikler/klikking-i-kjeven", "/sporsmal-og-svar"]) {
      await page.goto(path);
      const blocks = await page.locator('script[type="application/ld+json"]').allTextContents();
      expect(blocks.length, path).toBeGreaterThan(0);
      for (const block of blocks) {
        expect(JSON.parse(block), path).toHaveProperty("@context", "https://schema.org");
      }
    }
  });

  test("article: citations link to references and JSON-LD is present", async ({ page }) => {
    await page.goto("/artikler/klikking-i-kjeven");
    await page.getByRole("link", { name: "Kilde 1" }).first().click();
    await expect(page).toHaveURL(/#kilde-1$/);
    await expect(page.locator("#kilde-1")).toContainText("[KILDE MÅ LEGGES TIL]");
    const ld = await page.locator('script[type="application/ld+json"]').allTextContents();
    const types = ld
      .map((s) => JSON.parse(s) as { "@type": unknown })
      .map((d) => JSON.stringify(d["@type"]));
    expect(types.join()).toContain("MedicalWebPage");
    expect(types.join()).toContain("BreadcrumbList");
    await expect(page.getByRole("link", { name: "Demo Tannlege" })).toHaveAttribute(
      "href",
      "/fagpersoner/demo-tannlege",
    );
  });

  test("article list filters by category and keeps the filter in the URL", async ({ page }) => {
    await page.goto("/artikler");
    await page.getByLabel("Kategori").selectOption("egenbehandling");
    await page.getByRole("button", { name: "Vis artikler" }).click();
    await expect(page).toHaveURL(/kategori=egenbehandling/);
    await expect(page.getByText("1 artikkel")).toBeVisible();
    await expect(page.getByRole("heading", { level: 2, name: /kjeveøvelser/i })).toBeVisible();
  });

  test("search highlights matches and suggestions are keyboard accessible", async ({ page }) => {
    await page.goto("/sok?q=klikkingen");
    await expect(
      page.getByRole("heading", { level: 2, name: /treff for «klikkingen»/ }),
    ).toBeVisible();
    await expect(page.locator("mark").first()).toBeVisible();

    const box = page.getByRole("combobox", { name: "Hva leter du etter?" });
    await box.fill("bitskine");
    await expect(page.getByRole("option", { name: /Bittskinne/ })).toBeVisible();
    await box.press("ArrowDown");
    await box.press("Enter");
    await expect(page).toHaveURL(/\/artikler\/bittskinne$/);
  });

  test("feedback widget records one vote per page", async ({ page }) => {
    await page.goto("/kunnskap/behandling");
    await page.getByRole("button", { name: "Ja" }).click();
    await expect(page.getByText("Takk for tilbakemeldingen!")).toBeVisible();
    await page.reload();
    await expect(page.getByText("Du har allerede gitt tilbakemelding")).toBeVisible();
  });

  test("FAQ answers expand", async ({ page }) => {
    await page.goto("/sporsmal-og-svar");
    const first = page.locator("details").first();
    await first.locator("summary").click();
    await expect(first).toHaveAttribute("open", "");
  });

  test("contact form validates and then accepts a message", async ({ page }) => {
    await page.goto("/kontakt");
    await page.getByRole("button", { name: "Send melding" }).click();
    await expect(page.getByText("Noen felt må rettes")).toBeVisible();
    await page.getByLabel("Navn").fill("E2E Tester");
    await page.getByLabel("E-postadresse").fill("e2e-contact@example.test");
    await page.getByLabel("Emne").fill("Spørsmål om nettstedet");
    await page.getByLabel("Melding").fill("Dette er en testmelding fra ende-til-ende-testene.");
    await expect(page.locator('[name="cf-turnstile-response"]')).not.toHaveValue("", {
      timeout: 15_000,
    });
    await page.getByRole("button", { name: "Send melding" }).click();
    await expect(page.getByText("Takk! Vi har mottatt meldingen din")).toBeVisible();
  });

  test("directory filters by profession", async ({ page }) => {
    await page.goto("/fagpersoner?yrke=FYSIOTERAPEUT");
    await expect(page.getByRole("heading", { level: 2, name: "Demo Fysioterapeut" })).toBeVisible();
    await expect(page.getByRole("heading", { level: 2, name: "Demo Tannlege" })).toHaveCount(0);
  });

  test("unknown content returns 404", async ({ page }) => {
    for (const path of [
      "/artikler/finnes-ikke",
      "/kunnskap/finnes-ikke",
      "/fagpersoner/finnes-ikke",
      "/finnes-ikke-side",
    ]) {
      const res = await page.goto(path);
      expect(res?.status(), path).toBe(404);
    }
  });

  test("feeds and crawler files", async ({ request }) => {
    const rss = await request.get("/rss.xml");
    expect(rss.headers()["content-type"]).toContain("application/rss+xml");
    expect(await rss.text()).toContain("<item>");
    const sitemap = await request.get("/sitemap.xml");
    expect(await sitemap.text()).toContain("/artikler/klikking-i-kjeven");
    const llms = await request.get("/llms.txt");
    expect(llms.headers()["content-type"]).toContain("text/plain");
    expect(await llms.text()).toMatch(/^# KjeveHelse\n\n> .+/);
    expect(await llms.text()).toContain("/artikler/klikking-i-kjeven)");
    const home = await (await request.get("/")).text();
    expect(home).toMatch(/<link rel="canonical"/);

    const robots = await request.get("/robots.txt");
    expect(robots.status()).toBe(200);
  });

  test("MCP server card points to a working read-only server", async ({ request }) => {
    const card = await request.get("/.well-known/mcp/server-card.json");
    expect(card.status()).toBe(200);
    const { transport, tools } = (await card.json()) as {
      transport: { endpoint: string };
      tools: { name: string }[];
    };
    const rpc = async (method: string, params: object) => {
      const res = await request.post(transport.endpoint, {
        headers: { Accept: "application/json, text/event-stream" },
        data: { jsonrpc: "2.0", id: 1, method, params },
      });
      expect(res.status(), method).toBe(200);
      return res.text();
    };
    const init = await rpc("initialize", {
      protocolVersion: "2025-11-25",
      capabilities: {},
      clientInfo: { name: "e2e", version: "1" },
    });
    expect(init).toContain("KjeveHelse");
    const listed = await rpc("tools/list", {});
    for (const tool of tools) expect(listed).toContain(`"name":"${tool.name}"`);

    const found = await rpc("tools/call", {
      name: "search_content",
      arguments: { query: "klikking" },
    });
    expect(found).toContain("/artikler/klikking-i-kjeven");
    const read = (url: string) => rpc("tools/call", { name: "get_page", arguments: { url } });
    const article = await read("/artikler/klikking-i-kjeven");
    expect(article).toContain("Demo Tannlege");
    expect(article).toContain("erstatter ikke undersøkelse");
    expect(await read("/kunnskap/symptomer")).toContain("# Symptomer");
    for (const url of ["/admin", "/artikler/finnes-ikke", "https://example.com/"]) {
      expect(await read(url), url).toContain('"isError":true');
    }
    expect((await request.get(transport.endpoint)).status()).toBe(405);
  });
});
