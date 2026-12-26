import { execFile } from "node:child_process";
import { randomUUID } from "node:crypto";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { promisify } from "node:util";

import { expect, test } from "@playwright/test";
import sharp from "sharp";

import { expectNoA11yViolations } from "./a11y";
import { createSubmittedArticle, disconnect, getArticle, resetRateLimits } from "./support/db";
import { signInNewStaff } from "./support/staff";

/**
 * An administrator illustrates an article with an image and a video with subtitles, and readers
 * get all three. Needs the media worker and ffmpeg.
 */

test.use({ actionTimeout: 15_000 });
test.skip(({ isMobile }) => isMobile, "Desktop only");
test.beforeAll(resetRateLimits);
test.afterAll(disconnect);

/** Two seconds of test picture and tone. */
async function makeVideo(): Promise<Buffer> {
  const dir = await mkdtemp(path.join(tmpdir(), "e2e-video-"));
  try {
    const file = path.join(dir, "clip.mp4");
    await promisify(execFile)(process.env.FFMPEG_PATH || "ffmpeg", [
      ...["-f", "lavfi", "-i", "testsrc=size=1280x720:rate=25:duration=2"],
      ...["-f", "lavfi", "-i", "sine=duration=2"],
      ...["-c:v", "libx264", "-pix_fmt", "yuv420p", "-c:a", "aac", "-shortest", file],
    ]);
    return await readFile(file);
  } finally {
    await rm(dir, { recursive: true });
  }
}

test("images and videos with subtitles reach the reader", async ({ page, browser }) => {
  test.setTimeout(150_000);
  const admin = await signInNewStaff(page, "ADMIN", `E2e-${randomUUID()}`);
  const article = await createSubmittedArticle(admin.id, `Øvelser på video ${Date.now()}`, true);
  await page.goto(`/dashboard/artikler/${article.id}`);
  await page.getByRole("textbox", { name: "Artikkeltekst" }).click();
  await page.keyboard.press("ControlOrMeta+End");

  await page.getByRole("button", { name: "Bilde", exact: true }).click();
  const image = page.getByRole("dialog", { name: "Bilde" });
  await image.locator('input[type="file"]').setInputFiles({
    name: "ovelse.png",
    mimeType: "image/png",
    buffer: await sharp({ create: { width: 800, height: 500, channels: 3, background: "#4a9" } })
      .png()
      .toBuffer(),
  });
  await expect(image.getByRole("button", { name: /ovelse\.png/ })).toHaveAttribute(
    "aria-pressed",
    "true",
    { timeout: 60_000 },
  );
  await image.getByRole("textbox", { name: "Alternativ tekst" }).fill("Hånd som støtter haken");
  await image.getByRole("button", { name: "Sett inn bilde" }).click();
  await expect(image).toBeHidden();

  await page.getByRole("button", { name: "Video", exact: true }).click();
  const video = page.getByRole("dialog", { name: "Video" });
  await video.locator("#picker-upload-VIDEO").setInputFiles({
    name: "ovelse.mp4",
    mimeType: "video/mp4",
    buffer: await makeVideo(),
  });
  await expect(video.getByRole("button", { name: /ovelse\.mp4/ })).toHaveAttribute(
    "aria-pressed",
    "true",
    { timeout: 90_000 },
  );
  await video.getByLabel("Tittel").fill("Slik gjør du øvelsen");
  await video.locator("#picker-upload-CAPTION").setInputFiles({
    name: "ovelse.vtt",
    mimeType: "text/vtt",
    buffer: Buffer.from("WEBVTT\n\n00:00.000 --> 00:02.000\nÅpne munnen rolig\n"),
  });
  await expect(video.getByRole("button", { name: /ovelse\.vtt/ })).toHaveAttribute(
    "aria-pressed",
    "true",
    { timeout: 60_000 },
  );
  await expectNoA11yViolations(page);
  await video.getByRole("button", { name: "Sett inn video" }).click();
  await expect(video).toBeHidden();

  // Pictures and videos need the declaration about consent.
  await page.getByLabel(/har gitt skriftlig samtykke/).check();
  // Scrolled down in a long text, the toolbar stays below the page header instead of behind it.
  await page.evaluate(() =>
    window.scrollTo(
      0,
      document.querySelector('[role="toolbar"]')!.getBoundingClientRect().top +
        window.scrollY +
        100,
    ),
  );
  const header = (await page.getByRole("banner").boundingBox())!;
  const toolbar = (await page.getByRole("toolbar").boundingBox())!;
  expect(toolbar.y).toBeGreaterThanOrEqual(header.y + header.height - 1);

  await page.getByRole("button", { name: "Publiser nå" }).click();
  await page
    .getByRole("dialog", { name: "Publiser nå" })
    .getByRole("button", { name: "Publiser nå" })
    .click();
  await expect(page.getByText("Artikkelen er publisert.")).toBeVisible();

  const reader = await (await browser.newContext()).newPage();
  await reader.goto(`/artikler/${(await getArticle(article.id)).slug}`);
  const picture = reader.getByRole("img", { name: "Hånd som støtter haken" });
  await picture.scrollIntoViewIfNeeded();
  await expect
    .poll(() => picture.evaluate((el) => (el as HTMLImageElement).naturalWidth))
    .toBeGreaterThan(0);

  const player = reader.locator('video[aria-label="Slik gjør du øvelsen"]');
  await expect(player).toBeVisible();
  // Test browsers may lack the MP4 codec, so check the file itself instead of playback.
  const src = await player.locator("source").first().getAttribute("src");
  const file = await reader.request.get(src!, { headers: { Range: "bytes=0-99" } });
  expect(file.status()).toBe(206); // seeking works
  expect(file.headers()["content-type"]).toBe("video/mp4");
  // The browser itself accepted and read the subtitles.
  await expect
    .poll(() =>
      player.evaluate((el) => {
        const cue = (el as HTMLVideoElement).textTracks[0]?.cues?.[0];
        return cue ? (cue as VTTCue).text : null;
      }),
    )
    .toBe("Åpne munnen rolig");
  await expectNoA11yViolations(reader);
});
