/**
 * Creates the two buckets if missing and makes only the public bucket world-readable.
 * Run once per environment: `npm run storage:setup`. Idempotent.
 */
import "dotenv/config";

import {
  CreateBucketCommand,
  HeadBucketCommand,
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
}

main().catch((err: unknown) => {
  console.error(err);
  process.exitCode = 1;
});
