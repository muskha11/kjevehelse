import {
  AbortMultipartUploadCommand,
  CompleteMultipartUploadCommand,
  CreateMultipartUploadCommand,
  DeleteObjectCommand,
  GetObjectCommand,
  DeleteObjectsCommand,
  HeadObjectCommand,
  ListObjectsV2Command,
  PutObjectCommand,
  S3Client,
  UploadPartCommand,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";

import { env } from "@/env";

/**
 * S3 access shared by the Next.js app and the worker (no `server-only` guard, so the worker
 * can import it). App code imports `./s3`, which re-exports this behind the guard.
 */

export const s3 = new S3Client({
  region: env.S3_REGION,
  endpoint: env.S3_ENDPOINT,
  forcePathStyle: env.S3_FORCE_PATH_STYLE,
  credentials: { accessKeyId: env.S3_ACCESS_KEY_ID, secretAccessKey: env.S3_SECRET_ACCESS_KEY },
  // The SDK otherwise adds a CRC32 to every upload. In a presigned URL that is the checksum of an
  // empty body, so a provider that verifies it rejects the browser's real file.
  requestChecksumCalculation: "WHEN_REQUIRED",
  responseChecksumValidation: "WHEN_REQUIRED",
});

export const BUCKETS = { private: env.S3_BUCKET_PRIVATE, public: env.S3_BUCKET_PUBLIC } as const;
export type BucketName = keyof typeof BUCKETS;

/** MinIO in development has no KMS; every real provider gets server-side encryption. */
const sse =
  env.S3_ENDPOINT && /localhost|127\.0\.0\.1|minio/.test(env.S3_ENDPOINT)
    ? undefined
    : ("AES256" as const);

export async function putObject(
  bucket: BucketName,
  key: string,
  body: Uint8Array,
  contentType: string,
  cacheControl?: string,
): Promise<void> {
  await s3.send(
    new PutObjectCommand({
      Bucket: BUCKETS[bucket],
      Key: key,
      Body: body,
      ContentType: contentType,
      CacheControl: cacheControl,
      ServerSideEncryption: bucket === "private" ? sse : undefined,
    }),
  );
}

/** Streams a local file (worker temp files, e.g. transcoded video) into a bucket. */
export async function putObjectFile(
  bucket: BucketName,
  key: string,
  path: string,
  contentType: string,
  cacheControl?: string,
): Promise<void> {
  const { size } = await stat(path);
  await s3.send(
    new PutObjectCommand({
      Bucket: BUCKETS[bucket],
      Key: key,
      Body: createReadStream(path),
      ContentLength: size,
      ContentType: contentType,
      CacheControl: cacheControl,
      ServerSideEncryption: bucket === "private" ? sse : undefined,
    }),
  );
}

/** Deletes every object under a prefix (all derivatives of one media item). */
export async function deletePrefix(bucket: BucketName, prefix: string): Promise<void> {
  let token: string | undefined;
  do {
    const page = await s3.send(
      new ListObjectsV2Command({
        Bucket: BUCKETS[bucket],
        Prefix: prefix,
        ContinuationToken: token,
      }),
    );
    const keys = (page.Contents ?? []).flatMap((o) => (o.Key ? [{ Key: o.Key }] : []));
    if (keys.length > 0) {
      await s3.send(
        new DeleteObjectsCommand({ Bucket: BUCKETS[bucket], Delete: { Objects: keys } }),
      );
    }
    token = page.IsTruncated ? page.NextContinuationToken : undefined;
  } while (token);
}

export async function putPrivateObject(
  key: string,
  body: Uint8Array,
  contentType: string,
): Promise<void> {
  await putObject("private", key, body, contentType);
}

/** Reads a whole object into memory, refusing anything larger than `maxBytes`. */
export async function getObjectBytes(
  bucket: BucketName,
  key: string,
  maxBytes: number,
): Promise<Uint8Array> {
  const res = await s3.send(new GetObjectCommand({ Bucket: BUCKETS[bucket], Key: key }));
  if ((res.ContentLength ?? 0) > maxBytes)
    throw new Error(`Object ${key} exceeds ${maxBytes} bytes`);
  if (!res.Body) throw new Error(`Object ${key} has no body`);
  return res.Body.transformToByteArray();
}

/** First `length` bytes of an object (for magic-byte sniffing without downloading it all). */
export async function getObjectHead(
  bucket: BucketName,
  key: string,
  length: number,
): Promise<Uint8Array> {
  const res = await s3.send(
    new GetObjectCommand({ Bucket: BUCKETS[bucket], Key: key, Range: `bytes=0-${length - 1}` }),
  );
  if (!res.Body) return new Uint8Array();
  return res.Body.transformToByteArray();
}

export async function getObjectStream(bucket: BucketName, key: string) {
  const res = await s3.send(new GetObjectCommand({ Bucket: BUCKETS[bucket], Key: key }));
  if (!res.Body) throw new Error(`Object ${key} has no body`);
  return res.Body as NodeJS.ReadableStream & AsyncIterable<Uint8Array>;
}

export async function deleteObject(bucket: BucketName, key: string): Promise<void> {
  await s3.send(new DeleteObjectCommand({ Bucket: BUCKETS[bucket], Key: key }));
}

export async function headObject(bucket: BucketName, key: string) {
  return s3.send(new HeadObjectCommand({ Bucket: BUCKETS[bucket], Key: key }));
}

export function publicUrl(key: string): string {
  return `${env.S3_PUBLIC_URL}/${key}`;
}

/** Short-lived signed GET for private files. Forces download when `downloadName` is given. */
export async function signedPrivateUrl(
  key: string,
  options: { expiresIn?: number; downloadName?: string } = {},
): Promise<string> {
  return getSignedUrl(
    s3,
    new GetObjectCommand({
      Bucket: BUCKETS.private,
      Key: key,
      ResponseContentDisposition: options.downloadName
        ? `attachment; filename="${options.downloadName.replace(/[^\w.\- ]/g, "_")}"`
        : undefined,
    }),
    { expiresIn: options.expiresIn ?? 300 },
  );
}

/**
 * Presigned single PUT into the private bucket. Content type and length are part of the
 * signature, so the browser cannot upload something larger or of another declared type.
 * Encryption comes from the bucket's default (scripts/setup-storage.ts): asking for it here would
 * make it a signed header that the browser has to send too.
 */
export async function presignPut(
  key: string,
  contentType: string,
  contentLength: number,
): Promise<string> {
  return getSignedUrl(
    s3,
    new PutObjectCommand({
      Bucket: BUCKETS.private,
      Key: key,
      ContentType: contentType,
      ContentLength: contentLength,
    }),
    { expiresIn: 15 * 60, signableHeaders: new Set(["content-type", "content-length"]) },
  );
}

export async function createMultipart(key: string, contentType: string): Promise<string> {
  const res = await s3.send(
    new CreateMultipartUploadCommand({
      Bucket: BUCKETS.private,
      Key: key,
      ContentType: contentType,
      ServerSideEncryption: sse,
    }),
  );
  if (!res.UploadId) throw new Error("No UploadId from S3");
  return res.UploadId;
}

export async function presignPart(
  key: string,
  uploadId: string,
  partNumber: number,
): Promise<string> {
  return getSignedUrl(
    s3,
    new UploadPartCommand({
      Bucket: BUCKETS.private,
      Key: key,
      UploadId: uploadId,
      PartNumber: partNumber,
    }),
    { expiresIn: 60 * 60 },
  );
}

export async function completeMultipart(
  key: string,
  uploadId: string,
  parts: { PartNumber: number; ETag: string }[],
): Promise<void> {
  await s3.send(
    new CompleteMultipartUploadCommand({
      Bucket: BUCKETS.private,
      Key: key,
      UploadId: uploadId,
      MultipartUpload: { Parts: [...parts].sort((a, b) => a.PartNumber - b.PartNumber) },
    }),
  );
}

export async function abortMultipart(key: string, uploadId: string): Promise<void> {
  await s3.send(
    new AbortMultipartUploadCommand({ Bucket: BUCKETS.private, Key: key, UploadId: uploadId }),
  );
}
