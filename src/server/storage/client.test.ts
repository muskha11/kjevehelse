import { describe, expect, it, vi } from "vitest";

// A hosted provider, not MinIO: MinIO is more forgiving about what a presigned URL contains.
vi.mock("@/env", () => ({
  env: {
    S3_ENDPOINT: "https://s3.fr-par.scw.cloud",
    S3_REGION: "fr-par",
    S3_ACCESS_KEY_ID: "test",
    S3_SECRET_ACCESS_KEY: "test",
    S3_FORCE_PATH_STYLE: true,
    S3_BUCKET_PRIVATE: "private-bucket",
    S3_BUCKET_PUBLIC: "public-bucket",
    S3_PUBLIC_URL: "https://media.example.no",
  },
}));

const { presignPart, presignPut } = await import("./client");

describe("presigned browser uploads", () => {
  it("only signs headers that the browser sends", async () => {
    const url = new URL(await presignPut("a.png", "image/png", 10));
    expect(url.searchParams.get("X-Amz-SignedHeaders")).toBe("content-length;content-type;host");
  });

  it("stays on the endpoint origin allowed by the CSP", async () => {
    const url = new URL(await presignPut("a.png", "image/png", 10));
    expect(url.origin).toBe("https://s3.fr-par.scw.cloud");
  });

  it("carries no checksum of an empty body", async () => {
    for (const url of [
      await presignPut("a.png", "image/png", 10),
      await presignPart("a.mp4", "upload", 1),
    ]) {
      expect(url.toLowerCase()).not.toContain("checksum");
    }
  });
});
