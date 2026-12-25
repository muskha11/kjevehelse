/**
 * Creates the two buckets if missing, encrypts the private one by default and makes only the
 * public bucket world-readable.
 * Run once per environment: `npm run storage:setup`. Idempotent.
 */
import "dotenv/config";

import {
  CreateBucketCommand,
  HeadBucketCommand,
  PutBucketCorsCommand,
  PutBucketEncryptionCommand,
  PutBucketPolicyCommand,
  PutPublicAccessBlockCommand,
  S3Client,
} from "@aws-sdk/client-s3";

const required = (name: string): string => {
  const v = process.env[name];
  if (!v) throw new Error(`${name} is not set`);
  return v;
};

const endpointHost = process.env.S3_ENDPOINT ? new URL(process.env.S3_ENDPOINT).hostname : "";
/** MinIO in development and CI: no KMS and no per-bucket CORS. */
const isLocal = /^(localhost|127\.0\.0\.1|minio)$/.test(endpointHost);
const isScaleway = endpointHost.endsWith(".scw.cloud");

const s3 = new S3Client({
  region: required("S3_REGION"),
  endpoint: process.env.S3_ENDPOINT || undefined,
  forcePathStyle: process.env.S3_FORCE_PATH_STYLE === "true",
  credentials: {
    accessKeyId: required("S3_ACCESS_KEY_ID"),
    secretAccessKey: required("S3_SECRET_ACCESS_KEY"),
  },
});

async function ensureBucket(name: string): Promise<void> {
  try {
    await s3.send(new HeadBucketCommand({ Bucket: name }));
    console.log(`· bucket ${name} exists`);
  } catch {
    await s3.send(new CreateBucketCommand({ Bucket: name }));
    console.log(`✓ bucket ${name} created`);
  }
}

/**
 * Anonymous GetObject only (no listing). On Scaleway a bucket policy denies everything it does not
 * list, including our own API key, so the key's owner has to be allowed explicitly.
 */
function publicReadPolicy(bucket: string): object {
  if (!isScaleway) {
    return {
      Version: "2012-10-17",
      Statement: [
        {
          Effect: "Allow",
          Principal: { AWS: ["*"] },
          Action: ["s3:GetObject"],
          Resource: [`arn:aws:s3:::${bucket}/*`],
        },
      ],
    };
  }
  const owner = required("S3_POLICY_PRINCIPAL");
  if (!/^(application_id|user_id):[0-9a-f-]{36}$/.test(owner)) {
    throw new Error("S3_POLICY_PRINCIPAL must look like application_id:<uuid> or user_id:<uuid>");
  }
  return {
    Version: "2023-04-17",
    Id: "kjevehelse-public",
    Statement: [
      {
        Sid: "Site has full access",
        Effect: "Allow",
        Principal: { SCW: owner },
        Action: "*",
        Resource: [bucket, `${bucket}/*`],
      },
      {
        Sid: "Everyone can read objects",
        Effect: "Allow",
        Principal: "*",
        Action: "s3:GetObject",
        Resource: `${bucket}/*`,
      },
    ],
  };
}

async function main(): Promise<void> {
  const privateBucket = required("S3_BUCKET_PRIVATE");
  const publicBucket = required("S3_BUCKET_PUBLIC");
  await ensureBucket(privateBucket);
  await ensureBucket(publicBucket);

  // Private bucket: block all public access where the provider supports it (AWS/Scaleway).
  try {
    await s3.send(
      new PutPublicAccessBlockCommand({
        Bucket: privateBucket,
        PublicAccessBlockConfiguration: {
          BlockPublicAcls: true,
          IgnorePublicAcls: true,
          BlockPublicPolicy: true,
          RestrictPublicBuckets: true,
        },
      }),
    );
  } catch {
    console.log(
      "· public access block not supported by this provider (private bucket has no policy)",
    );
  }

  // Files uploaded by browsers are encrypted at rest without the browser having to ask for it.
  if (!isLocal) {
    await s3.send(
      new PutBucketEncryptionCommand({
        Bucket: privateBucket,
        ServerSideEncryptionConfiguration: {
          Rules: [{ ApplyServerSideEncryptionByDefault: { SSEAlgorithm: "AES256" } }],
        },
      }),
    );
    console.log(`✓ ${privateBucket} encrypts new objects by default`);
  }

  await s3.send(
    new PutBucketPolicyCommand({
      Bucket: publicBucket,
      Policy: JSON.stringify(publicReadPolicy(publicBucket)),
    }),
  );
  console.log(`✓ ${publicBucket} is publicly readable (objects only)`);

  // Private bucket: browsers upload with presigned PUTs from the site's origin only, and must be
  // able to read the ETag of each multipart part.
  const appOrigin = new URL(required("APP_URL")).origin;
  try {
    await s3.send(
      new PutBucketCorsCommand({
        Bucket: privateBucket,
        CORSConfiguration: {
          CORSRules: [
            {
              AllowedOrigins: [appOrigin],
              AllowedMethods: ["PUT"],
              AllowedHeaders: ["content-type"],
              ExposeHeaders: ["ETag"],
              MaxAgeSeconds: 3600,
            },
          ],
        },
      }),
    );
    console.log(`✓ ${privateBucket} accepts browser uploads from ${appOrigin}`);
  } catch (err) {
    // MinIO configures CORS server-wide (MINIO_API_CORS_ALLOW_ORIGIN) and rejects bucket rules.
    // Anywhere else uploads would fail in the browser, so stop the release instead.
    if (!isLocal) throw err;
    console.log(
      `· bucket CORS not supported by MinIO (${(err as Error).name}); it allows all origins`,
    );
  }
}

main().catch((err: unknown) => {
  console.error(err);
  process.exitCode = 1;
});
