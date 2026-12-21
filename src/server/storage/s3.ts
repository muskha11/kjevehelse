import "server-only";

import {
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

import { env } from "@/env";

export const s3 = new S3Client({
  region: env.S3_REGION,
  endpoint: env.S3_ENDPOINT,
  forcePathStyle: env.S3_FORCE_PATH_STYLE,
  credentials: { accessKeyId: env.S3_ACCESS_KEY_ID, secretAccessKey: env.S3_SECRET_ACCESS_KEY },
});

export const BUCKETS = { private: env.S3_BUCKET_PRIVATE, public: env.S3_BUCKET_PUBLIC } as const;

export async function putPrivateObject(
  key: string,
  body: Uint8Array,
  contentType: string,
): Promise<void> {
  await s3.send(
    new PutObjectCommand({
      Bucket: BUCKETS.private,
      Key: key,
      Body: body,
      ContentType: contentType,
      ServerSideEncryption: env.S3_ENDPOINT?.includes("localhost") ? undefined : "AES256",
    }),
  );
}

/** Short-lived signed GET for private files (documents, originals). Forces download for non-images. */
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

export async function deleteObject(bucket: "private" | "public", key: string): Promise<void> {
  await s3.send(new DeleteObjectCommand({ Bucket: BUCKETS[bucket], Key: key }));
}

export async function headObject(bucket: "private" | "public", key: string) {
  return s3.send(new HeadObjectCommand({ Bucket: BUCKETS[bucket], Key: key }));
}

export function publicUrl(key: string): string {
  return `${env.S3_PUBLIC_URL}/${key}`;
}
