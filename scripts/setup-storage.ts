/**
 * Creates the two buckets if missing and makes only the public bucket world-readable.
 * Run once per environment: `npm run storage:setup`. Idempotent.
 */
import "dotenv/config";

import {
  CreateBucketCommand,
  HeadBucketCommand,
  PutBucketCorsCommand,
  PutBucketPolicyCommand,
  PutPublicAccessBlockCommand,
  S3Client,
} from "@aws-sdk/client-s3";

const required = (name: string): string => {
  const v = process.env[name];
  if (!v) throw new Error(`${name} is not set`);
  return v;
};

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

  // Public bucket: anonymous GetObject only (no listing).
  await s3.send(
    new PutBucketPolicyCommand({
      Bucket: publicBucket,
      Policy: JSON.stringify({
        Version: "2012-10-17",
        Statement: [
          {
            Effect: "Allow",
            Principal: { AWS: ["*"] },
            Action: ["s3:GetObject"],
            Resource: [`arn:aws:s3:::${publicBucket}/*`],
          },
        ],
      }),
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
    console.log(
      `· bucket CORS not supported here (${(err as Error).name}). Make sure the storage allows ` +
        `origin ${appOrigin}, method PUT, header content-type and exposes ETag (docs/SETUP.md).`,
    );
  }
}

main().catch((err: unknown) => {
  console.error(err);
  process.exitCode = 1;
});
