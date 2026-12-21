import { randomUUID } from "node:crypto";

import { hash } from "@node-rs/argon2";

import { createPrismaClient } from "../../src/server/db-client";

const db = createPrismaClient(
  process.env.DATABASE_URL ?? "postgresql://kjevehelse:kjevehelse@localhost:5432/kjevehelse",
);

/** Creates a verified, approved staff user without 2FA, so the test can walk through enrolment. */
export async function createStaffUser(role: "ADMIN" | "EDITOR", password: string) {
  const email = `e2e-${role.toLowerCase()}-${Date.now()}@example.test`;
  const user = await db.user.create({
    data: {
      id: randomUUID(),
      email,
      name: `E2E ${role}`,
      emailVerified: true,
      role,
      status: "APPROVED",
    },
  });
  await db.account.create({
    data: {
      id: randomUUID(),
      userId: user.id,
      accountId: user.id,
      providerId: "credential",
      password: await hash(password, {
        algorithm: 2,
        memoryCost: 19456,
        timeCost: 2,
        parallelism: 1,
      }),
    },
  });
  return { id: user.id, email };
}

/** Repeated local runs share one IP; clear limiter counters so each run starts fresh. */
export async function resetRateLimits() {
  await db.rateLimit.deleteMany();
  await db.authRateLimit.deleteMany();
}

export async function disconnect() {
  await db.$disconnect();
}
