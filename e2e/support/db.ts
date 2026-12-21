import { randomUUID } from "node:crypto";

import { hash } from "@node-rs/argon2";

import { createPrismaClient } from "../../src/server/db-client";

const db = createPrismaClient(
  process.env.DATABASE_URL ?? "postgresql://kjevehelse:kjevehelse@localhost:5432/kjevehelse",
);

const hashPassword = (password: string) =>
  hash(password, { algorithm: 2, memoryCost: 19456, timeCost: 2, parallelism: 1 });

/** Creates a verified dentist (approved or pending) who can sign in with email + password. */
export async function createProfessionalUser(
  password: string,
  status: "APPROVED" | "PENDING" = "APPROVED",
) {
  const id = randomUUID();
  const email = `e2e-pro-${Date.now()}@example.test`;
  await db.user.create({
    data: {
      id,
      email,
      name: `E2E Tannlege ${id.slice(0, 6)}`,
      emailVerified: true,
      role: status === "APPROVED" ? "DENTIST" : "PENDING_PROFESSIONAL",
      status,
    },
  });
  await db.account.create({
    data: {
      id: randomUUID(),
      userId: id,
      accountId: id,
      providerId: "credential",
      password: await hashPassword(password),
    },
  });
  return { id, email };
}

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
      password: await hashPassword(password),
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

export async function getProfile(userId: string) {
  return db.professionalProfile.findUnique({ where: { userId } });
}
