import sharp from "sharp";
import { describe, expect, it } from "vitest";

import { SETTINGS_DEFAULTS } from "@/lib/settings";

import { parseClamdReply } from "./clamav";
import { processImage, targetWidths } from "./image";
import { maxBytesFor } from "./limits";
import { isAllowed, isWebVtt, sniff } from "./validate";
import { targetHeights, transcodeArgs } from "./video";

describe("upload validation", () => {
  it("identifies files by content, not by name or declared type", async () => {
    const png = await sharp({ create: { width: 4, height: 4, channels: 3, background: "#fff" } })
      .png()
      .toBuffer();
    expect(await sniff(png)).toMatchObject({ mime: "image/png" });
    expect(isAllowed("IMAGE", "image/png")).toBe(true);
    // A PDF is a valid document but never an image.
    const pdf = new TextEncoder().encode("%PDF-1.7\n1 0 obj\n<<>>\nendobj\n");
    expect((await sniff(pdf))?.mime).toBe("application/pdf");
    expect(isAllowed("IMAGE", "application/pdf")).toBe(false);
    expect(isAllowed("DOCUMENT", "application/pdf")).toBe(true);
  });

  it("rejects SVG and HTML disguised as images", async () => {
    const svg = new TextEncoder().encode(
      '<svg xmlns="http://www.w3.org/2000/svg"><script>x</script></svg>',
    );
    const type = await sniff(svg);
    expect(type === null || !isAllowed("IMAGE", type.mime)).toBe(true);
    const html = new TextEncoder().encode("<!doctype html><script>alert(1)</script>");
    expect(await sniff(html)).toBeNull();
  });

  it("accepts only real WebVTT captions", () => {
    expect(isWebVtt(new TextEncoder().encode("WEBVTT\n\n00:00.000 --> 00:01.000\nHei"))).toBe(true);
    expect(isWebVtt(new TextEncoder().encode("\uFEFFWEBVTT - tittel\n"))).toBe(true);
    expect(isWebVtt(new TextEncoder().encode("1\n00:00:00,000 --> 00:00:01,000\nSRT"))).toBe(false);
    expect(isWebVtt(new Uint8Array([...new TextEncoder().encode("WEBVTT\n"), 0, 1, 2]))).toBe(
      false,
    );
  });

  it("derives size limits from settings", () => {
    const limits = SETTINGS_DEFAULTS.uploads;
    expect(maxBytesFor("IMAGE", limits)).toBe(15 * 1024 * 1024);
    expect(maxBytesFor("CAPTION", limits)).toBe(512 * 1024);
    expect(maxBytesFor("VIDEO", { ...limits, videoMaxMb: 100 })).toBe(100 * 1024 * 1024);
  });
});

describe("clamd replies", () => {
  it("parses clean, infected and unexpected replies", () => {
    expect(parseClamdReply("stream: OK\0")).toEqual({ clean: true });
    expect(parseClamdReply("stream: Eicar-Test-Signature FOUND\0")).toEqual({
      clean: false,
      signature: "Eicar-Test-Signature",
    });
    expect(() => parseClamdReply("INSTREAM size limit exceeded. ERROR")).toThrow();
  });
});

describe("image derivatives", () => {
  it("never upscales and always includes the largest usable width", () => {
    expect(targetWidths(4000)).toEqual([320, 640, 960, 1280, 1920]);
    expect(targetWidths(800)).toEqual([320, 640, 800]);
    expect(targetWidths(200)).toEqual([200]);
  });

  it("applies EXIF rotation and strips metadata", async () => {
    const input = await sharp({
      create: { width: 60, height: 40, channels: 3, background: "#3a7" },
    })
      .jpeg()
      .withExif({ IFD0: { Copyright: "private-marker" } })
      .withMetadata({ orientation: 6 })
      .toBuffer();
    const out = await processImage(input);
    expect([out.width, out.height]).toEqual([40, 60]);
    expect(out.blurDataUrl).toMatch(/^data:image\/webp;base64,/);
    expect(out.variants.map((v) => v.format).sort()).toEqual(["avif", "jpeg", "webp"]);
    for (const v of out.variants) {
      const meta = await sharp(v.bytes).metadata();
      expect(meta.exif).toBeUndefined();
      expect(meta.orientation ?? 1).toBe(1);
    }
  });

  it("refuses decompression bombs", async () => {
    const huge = await sharp({
      create: { width: 10_000, height: 6_000, channels: 3, background: "#000" },
    })
      .png({ compressionLevel: 9 })
      .toBuffer();
    await expect(processImage(huge)).rejects.toThrow(/pixel/i);
  });
});

describe("video transcoding", () => {
  it("never upscales", () => {
    expect(targetHeights(2160)).toEqual([720, 1080]);
    expect(targetHeights(720)).toEqual([720]);
    expect(targetHeights(481)).toEqual([480]);
  });

  it("strips metadata and keeps a web-friendly MP4", () => {
    const args = transcodeArgs("in", "out.mp4", 720, false);
    expect(args).toEqual(
      expect.arrayContaining(["-map_metadata", "-1", "-an", "+faststart", "libx264"]),
    );
    expect(args.at(-1)).toBe("out.mp4");
  });
});
