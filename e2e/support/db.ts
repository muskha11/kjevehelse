import { randomUUID } from "node:crypto";

import { hash } from "@node-rs/argon2";

import { createPrismaClient } from "../../src/server/db-client";
import { deleteStaleRegistrations } from "../../worker/registrations";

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

const words = (n: number) =>
  Array.from(
    { length: n },
    (_, i) => ["kjeven", "muskler", "smerte", "behandling", "øvelser"][i % 5],
  ).join(" ");

/** A minimal approved public profile. */
export async function createProfile(userId: string) {
  const slug = `e2e-${randomUUID().slice(0, 8)}`;
  await db.professionalProfile.create({
    data: {
      userId,
      slug,
      profession: "TANNLEGE",
      authorization: "Testautorisasjon",
      workplace: "Testklinikken",
      city: "Oslo",
      visible: true,
      termsAcceptedAt: new Date(),
    },
  });
  return slug;
}

/** An article that passes the submission checklist: submitted (locked) unless `draft` is set. */
export async function createSubmittedArticle(authorId: string, title: string, draft = false) {
  const category = await db.category.findFirstOrThrow({ orderBy: { sortOrder: "asc" } });
  const content = {
    type: "doc",
    content: [
      { type: "heading", attrs: { level: 2 }, content: [{ type: "text", text: "Bakgrunn" }] },
      {
        type: "paragraph",
        content: [
          { type: "text", text: `${words(180)}.` },
          { type: "citation", attrs: { refKey: "test2026" } },
        ],
      },
    ],
  };
  const article = await db.article.create({
    data: {
      slug: `e2e-${randomUUID().slice(0, 8)}`,
      authorId,
      categoryId: category.id,
      status: draft ? "DRAFT" : "SUBMITTED",
    },
  });
  const revision = await db.articleRevision.create({
    data: {
      articleId: article.id,
      version: 1,
      title,
      summary:
        "En kort ingress som forklarer hva artikkelen handler om, skrevet for testing av flyten.",
      content,
      disclosure: "Ingen",
      rightsConfirmed: true,
      wordCount: 182,
      lockedAt: draft ? null : new Date(),
      createdById: authorId,
      references: {
        create: { key: "test2026", authors: "Testesen A", title: "En testkilde", year: 2026 },
      },
    },
  });
  await db.article.update({ where: { id: article.id }, data: { draftRevisionId: revision.id } });
  return { id: article.id, slug: article.slug };
}

export async function getArticle(id: string) {
  return db.article.findUniqueOrThrow({ where: { id } });
}

/** Moves a scheduled publication into the past so the worker picks it up on its next tick. */
export async function makeScheduleDue(id: string) {
  await db.article.update({ where: { id }, data: { scheduledAt: new Date(Date.now() - 1000) } });
}

export async function createContactMessage(subject: string) {
  return db.contactMessage.create({
    data: {
      name: "E2E Avsender",
      email: "e2e-inbox@example.test",
      subject,
      message: "Hei, dette er en testmelding fra E2E.",
    },
  });
}

export async function getContactMessage(id: string) {
  return db.contactMessage.findUnique({ where: { id } });
}

export async function getRedirect(fromPath: string) {
  return db.redirect.findUnique({ where: { fromPath } });
}

export async function getUser(id: string) {
  return db.user.findUniqueOrThrow({ where: { id }, select: { role: true } });
}

export async function getUserForDeletionCheck(id: string) {
  const [user, articles, profile, sessions] = await Promise.all([
    db.user.findUniqueOrThrow({
      where: { id },
      select: { name: true, email: true, deletedAt: true },
    }),
    db.article.count({ where: { authorId: id } }),
    db.professionalProfile.count({ where: { userId: id } }),
    db.session.count({ where: { userId: id } }),
  ]);
  return { ...user, articles, profile, sessions };
}

/** A registration as the form leaves it, moved back in time. `updatedAt` is when it was rejected. */
export async function createOldRegistration(input: {
  status: "PENDING" | "REJECTED" | "APPROVED";
  emailVerified: boolean;
  createdAt: Date;
  updatedAt: Date;
}) {
  const id = randomUUID();
  const { status } = input;
  return db.user.create({
    data: {
      id,
      name: "E2E Registrering",
      email: `e2e-reg-${id}@example.test`,
      role: status === "APPROVED" ? "DENTIST" : "PENDING_PROFESSIONAL",
      ...input,
      profile: {
        create: {
          slug: `e2e-reg-${id}`,
          profession: "TANNLEGE",
          visible: false,
          termsAcceptedAt: input.createdAt,
        },
      },
    },
    select: { id: true, email: true },
  });
}

export const runRegistrationRetention = (cutoff: Date) => deleteStaleRegistrations(db, cutoff);
