import { randomUUID } from "node:crypto";

import { expect, type Page, test } from "@playwright/test";

import { expectNoA11yViolations } from "./a11y";
import {
  createProfessionalUser,
  createSubmittedArticle,
  disconnect,
  getArticle,
  makeScheduleDue,
  resetRateLimits,
} from "./support/db";
import { signInNewStaff } from "./support/staff";

/**
 * Phase 5 exit criterion: submit → review → publish → visible; unpublish → gone.
 * Also: request changes round trip, comments, scheduled publishing through the worker.
 */

test.skip(({ isMobile }) => isMobile, "Desktop only");
test.describe.configure({ mode: "serial" });

const password = `E2e-${randomUUID()}`;
const title = `Kjevesmerte og søvn ${Date.now()}`;
let author = { id: "", email: "" };
let article = { id: "", slug: "" };

test.beforeAll(async () => {
  await resetRateLimits();
  author = await createProfessionalUser(password);
  article = await createSubmittedArticle(author.id, title);
});
test.afterAll(disconnect);

async function authorLogin(page: Page, next: string) {
  await page.goto(`/logg-inn?neste=${next}`);
  await page.getByLabel("E-postadresse").fill(author.email);
  await page.getByLabel("Passord", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Logg inn" }).click();
  await expect(page).toHaveURL((url) => url.pathname === next);
}

test("submit → changes requested → resubmit → publish → unpublish", async ({ page, browser }) => {
  test.setTimeout(120_000);
  page.on("dialog", (d) => void d.accept());
  await signInNewStaff(page, "ADMIN", password);

  // The submission is waiting in the review queue (searched, since the queue lists the oldest first
  // and earlier runs leave submissions behind in a reused database).
  await page.goto(`/admin/artikler?q=${encodeURIComponent(title)}`);
  await expectNoA11yViolations(page);
  await page.getByRole("link", { name: title }).click();
  await expect(page.getByRole("heading", { level: 1, name: title })).toBeVisible();
  await expect(page.getByText("Alle krav er oppfylt.")).toBeVisible();
  await expectNoA11yViolations(page);

  // Not yet public.
  const anon = await browser.newPage();
  expect((await anon.goto(`/artikler/${article.slug}`))?.status()).toBe(404);

  // Request changes: a message is required.
  await page.getByRole("button", { name: "Start vurdering" }).click();
  await expect(page.getByText("Vurderingen er startet.")).toBeVisible();
  await page.getByRole("button", { name: "Be om endringer" }).click();
  await expect(
    page.getByText("Skriv en melding til forfatteren (minst 5 tegn).").first(),
  ).toBeVisible();
  await page.getByLabel("Melding til forfatteren").fill("Legg til en kilde om søvnbruksisme.");
  await page.getByRole("button", { name: "Be om endringer" }).click();
  await expect(page.getByText("Forfatteren er bedt om å gjøre endringer.")).toBeVisible();

  // The author sees the feedback, can edit again, replies and resubmits.
  const authorPage = await browser.newPage();
  await authorLogin(authorPage, `/dashboard/artikler/${article.id}`);
  await expect(authorPage.getByText("Legg til en kilde om søvnbruksisme.")).toBeVisible();
  await expect(authorPage.getByRole("textbox", { name: "Artikkeltekst" })).toBeVisible();
  await authorPage.getByLabel("Ny kommentar").fill("Kilden er lagt til.");
  await authorPage.getByRole("button", { name: "Send kommentar" }).click();
  await expect(authorPage.getByText("Kommentaren er sendt.")).toBeVisible();
  await authorPage.getByRole("button", { name: "Send til vurdering" }).click();
  await authorPage.getByRole("dialog").getByRole("button", { name: "Send til vurdering" }).click();
  await expect(
    authorPage.getByText(/venter på vurdering|sendt til vurdering/i).first(),
  ).toBeVisible();

  // Approve and publish.
  await page.reload();
  await expect(page.getByText("Kilden er lagt til.")).toBeVisible();
  await page.getByRole("button", { name: "Godkjenn" }).click();
  await expect(page.getByText(/Artikkelen er godkjent/)).toBeVisible();
  await page.getByRole("button", { name: "Publiser nå" }).click();
  await expect(page.getByText("Artikkelen er publisert.")).toBeVisible();

  // Visible to everyone, and in search. (Saving before resubmission gave it a slug from the title.)
  const slug = (await getArticle(article.id)).slug;
  expect(slug).not.toBe(article.slug);
  expect((await anon.goto(`/artikler/${slug}`))?.status()).toBe(200);
  await expect(anon.getByRole("heading", { level: 1, name: title })).toBeVisible();
  await anon.goto(`/sok?q=${encodeURIComponent("søvn")}`);
  await expect(anon.getByRole("link", { name: title })).toBeVisible();

  // The author was told.
  await authorPage.goto("/dashboard");
  await expect(authorPage.getByText(`«${title}» er publisert.`).first()).toBeVisible();

  // Unpublish → gone from the site and search.
  await page.getByRole("button", { name: "Avpubliser" }).click();
  await expect(page.getByText("Artikkelen er avpublisert.")).toBeVisible();
  expect((await anon.goto(`/artikler/${slug}`))?.status()).toBe(404);
  await anon.goto(`/sok?q=${encodeURIComponent("søvn")}`);
  await expect(anon.getByRole("link", { name: title })).toHaveCount(0);

  // Republish works too.
  await page.getByRole("button", { name: "Publiser igjen" }).click();
  await expect(page.getByText("Artikkelen er publisert igjen.")).toBeVisible();
  expect((await anon.goto(`/artikler/${slug}`))?.status()).toBe(200);
});

test("scheduled publishing goes live through the worker", async ({ page, browser }) => {
  test.setTimeout(150_000);
  const scheduledTitle = `Planlagt artikkel ${Date.now()}`;
  const scheduled = await createSubmittedArticle(author.id, scheduledTitle);
  await signInNewStaff(page, "ADMIN", password);
  await page.goto(`/admin/artikler/${scheduled.id}`);
  await page.getByRole("button", { name: "Godkjenn" }).click();
  await expect(page.getByText(/Artikkelen er godkjent/)).toBeVisible();

  // A time in the past is refused.
  await page.getByLabel("Publiser tidspunkt (norsk tid)").fill("2020-01-01T08:00");
  await page.getByRole("button", { name: "Planlegg publisering" }).click();
  await expect(
    page.getByText("Velg et tidspunkt fram i tid, senest om ett år.").first(),
  ).toBeVisible();

  await page.getByLabel("Publiser tidspunkt (norsk tid)").fill("2099-01-01T08:00");
  await page.getByRole("button", { name: "Planlegg publisering" }).click();
  await expect(
    page.getByText("Velg et tidspunkt fram i tid, senest om ett år.").first(),
  ).toBeVisible();

  const soon = new Date(Date.now() + 2 * 86_400_000);
  const local = new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Europe/Oslo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(soon);
  await page.getByLabel("Publiser tidspunkt (norsk tid)").fill(`${local}T09:30`);
  await page.getByRole("button", { name: "Planlegg publisering" }).click();
  await expect(page.getByText("Publiseringen er planlagt.")).toBeVisible();
  const stored = await getArticle(scheduled.id);
  expect(stored.status).toBe("APPROVED");
  // 09:30 in Oslo is 07:30 or 08:30 UTC depending on DST.
  expect(stored.scheduledAt?.toISOString()).toMatch(new RegExp(`^${local}T0[78]:30`));

  // Pretend the time has come; the worker publishes within its one-minute tick.
  await makeScheduleDue(scheduled.id);
  await expect
    .poll(async () => (await getArticle(scheduled.id)).status, {
      timeout: 90_000,
      intervals: [2000],
    })
    .toBe("PUBLISHED");
  const anon = await browser.newPage();
  expect((await anon.goto(`/artikler/${scheduled.slug}`))?.status()).toBe(200);
  await anon.goto("/artikler");
  await expect(anon.getByRole("link", { name: scheduledTitle })).toBeVisible();
});
