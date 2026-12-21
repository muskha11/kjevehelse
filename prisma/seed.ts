/**
 * Idempotent seed. Safe to run repeatedly: existing rows are never overwritten.
 *
 *   npm run db:seed            – settings, admin user, taxonomy, draft pages and FAQ
 *   npm run db:seed -- --demo  – additionally publishes the draft pages and FAQ, and adds two
 *                                demo professionals with four demo articles (placeholder
 *                                references), so the public site has content locally.
 *                                Never use in production.
 */
import "dotenv/config";

import { randomUUID } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import type { Prisma } from "@/generated/prisma/client";
import { docToPlainText, wordCount } from "@/lib/editor/analyze";
import { markdownToDoc } from "@/lib/editor/from-markdown";
import { parseDoc } from "@/lib/editor/schema";
import { SETTINGS_DEFAULTS } from "@/lib/settings";
import { TOPICS } from "@/lib/topics";
import { hashPassword } from "@/server/auth/password";
import { createPrismaClient } from "@/server/db-client";
import { indexArticle, searchableText } from "@/server/search/indexing";

import { DEMO_PROFESSIONALS, PLACEHOLDER_REFERENCES } from "./seed-content/demo";
import { FAQ_SEED } from "./seed-content/faq";

const here = path.dirname(fileURLToPath(import.meta.url));
const demo = process.argv.includes("--demo") || process.env.SEED_DEMO === "true";

const url = process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL is not set");
if (demo && process.env.NODE_ENV === "production") {
  throw new Error("--demo seeding is not allowed with NODE_ENV=production");
}
const db = createPrismaClient(url);

type Frontmatter = { title: string; summary: string; body: string; meta: Record<string, string> };

function readMarkdown(file: string): Frontmatter {
  const raw = readFileSync(file, "utf8");
  const m = /^---\n([\s\S]*?)\n---\n([\s\S]*)$/.exec(raw);
  if (!m) throw new Error(`Missing frontmatter in ${file}`);
  const meta = Object.fromEntries(
    m[1]!.split("\n").map((line) => {
      const i = line.indexOf(":");
      return [line.slice(0, i).trim(), line.slice(i + 1).trim()];
    }),
  ) as Record<string, string>;
  if (!meta.title || !meta.summary) throw new Error(`title/summary missing in ${file}`);
  return { title: meta.title, summary: meta.summary, body: m[2]!, meta };
}

async function seedSettings() {
  for (const [key, value] of Object.entries(SETTINGS_DEFAULTS)) {
    await db.siteSetting.upsert({
      where: { key },
      create: { key, value: value as Prisma.InputJsonValue },
      update: {},
    });
  }
  console.log("✓ settings");
}

async function seedAdmin() {
  const email = process.env.SEED_ADMIN_EMAIL;
  const password = process.env.SEED_ADMIN_PASSWORD;
  if (!email || !password) {
    console.log("· admin skipped (SEED_ADMIN_EMAIL / SEED_ADMIN_PASSWORD not set)");
    return;
  }
  const existing = await db.user.findUnique({ where: { email } });
  if (existing) {
    console.log(`· admin ${email} already exists`);
    return;
  }
  const id = randomUUID();
  await db.user.create({
    data: {
      id,
      email,
      name: "Administrator",
      emailVerified: true,
      role: "ADMIN",
      status: "APPROVED",
      accounts: {
        create: {
          id: randomUUID(),
          accountId: id,
          providerId: "credential",
          password: await hashPassword(password),
        },
      },
    },
  });
  console.log(`✓ admin ${email} (2FA must be set up at first login)`);
}

const CATEGORIES = [
  { slug: "kjeveledd-og-muskler", name: "Kjeveledd og muskler" },
  { slug: "behandling", name: "Behandling" },
  { slug: "egenbehandling", name: "Egenbehandling" },
  { slug: "tanngnissing", name: "Tanngnissing" },
  { slug: "barn-og-unge", name: "Barn og unge" },
  { slug: "smerte-stress-og-sovn", name: "Smerte, stress og søvn" },
];

const TAGS = [
  ["klikking", "Klikking"],
  ["lasning", "Låsning"],
  ["hodepine", "Hodepine"],
  ["bittskinne", "Bittskinne"],
  ["fysioterapi", "Fysioterapi"],
  ["kjeveovelser", "Kjeveøvelser"],
  ["stress", "Stress"],
  ["sovn", "Søvn"],
] as const;

async function seedTaxonomy() {
  for (const [i, c] of CATEGORIES.entries()) {
    await db.category.upsert({
      where: { slug: c.slug },
      create: { ...c, sortOrder: i },
      update: {},
    });
  }
  for (const [slug, name] of TAGS) {
    await db.tag.upsert({ where: { slug }, create: { slug, name }, update: {} });
  }
  console.log("✓ categories and tags");
}

async function seedPage(
  kind: "TOPIC" | "STATIC",
  slug: string,
  file: string,
  sortOrder: number,
  icon?: string,
) {
  const existing = await db.page.findUnique({ where: { slug } });
  if (existing) return false;
  const { title, summary, body } = readMarkdown(file);
  const content = markdownToDoc(body);
  await db.$transaction(async (tx) => {
    const page = await tx.page.create({
      data: { slug, kind, status: kind === "TOPIC" ? "NEEDS_REVIEW" : "DRAFT", sortOrder, icon },
    });
    const revision = await tx.pageRevision.create({
      data: {
        pageId: page.id,
        version: 1,
        title,
        summary,
        content: content as unknown as Prisma.InputJsonValue,
        searchText: searchableText(title, summary, content),
      },
    });
    if (demo) {
      await tx.page.update({
        where: { id: page.id },
        data: { status: "PUBLISHED", publishedRevisionId: revision.id },
      });
    }
  });
  return true;
}

async function seedPages() {
  let created = 0;
  for (const [i, t] of TOPICS.entries()) {
    if (
      await seedPage(
        "TOPIC",
        t.slug,
        path.join(here, "seed-content/topics", `${t.slug}.md`),
        i,
        t.icon,
      )
    )
      created++;
  }
  const pagesDir = path.join(here, "seed-content/pages");
  for (const [i, f] of readdirSync(pagesDir)
    .filter((f) => f.endsWith(".md"))
    .sort()
    .entries()) {
    if (await seedPage("STATIC", f.replace(/\.md$/, ""), path.join(pagesDir, f), i)) created++;
  }
  console.log(`✓ pages (${created} created${demo ? ", published for demo" : ", as drafts"})`);
}

async function seedFaq() {
  let created = 0;
  for (const [ci, cat] of FAQ_SEED.entries()) {
    const category = await db.faqCategory.upsert({
      where: { slug: cat.slug },
      create: { slug: cat.slug, name: cat.name, sortOrder: ci },
      update: {},
    });
    for (const [ii, item] of cat.items.entries()) {
      const exists = await db.faqItem.findFirst({
        where: { categoryId: category.id, question: item.q },
      });
      if (exists) continue;
      const answer = markdownToDoc(item.a);
      await db.faqItem.create({
        data: {
          categoryId: category.id,
          question: item.q,
          answer: answer as unknown as Prisma.InputJsonValue,
          answerText: docToPlainText(answer),
          published: demo,
          sortOrder: ii,
        },
      });
      created++;
    }
  }
  console.log(`✓ faq (${created} created)`);
}

/** Fills `searchText` for page revisions created before the column existed. */
async function backfillPageSearch() {
  const revisions = await db.pageRevision.findMany({
    where: { searchText: "" },
    select: { id: true, title: true, summary: true, content: true },
  });
  for (const r of revisions) {
    await db.pageRevision.update({
      where: { id: r.id },
      data: { searchText: searchableText(r.title, r.summary, parseDoc(r.content)) },
    });
  }
  if (revisions.length) console.log(`✓ page search text (${revisions.length} backfilled)`);
}

async function seedDemoProfessionals(): Promise<Map<string, string>> {
  const ids = new Map<string, string>();
  for (const p of DEMO_PROFESSIONALS) {
    const existing = await db.user.findUnique({ where: { email: p.email }, select: { id: true } });
    if (existing) {
      ids.set(p.key, existing.id);
      continue;
    }
    const id = randomUUID();
    // No credential account: demo profiles cannot sign in.
    await db.user.create({
      data: {
        id,
        email: p.email,
        name: p.name,
        emailVerified: true,
        role: "DENTIST",
        status: "APPROVED",
        profile: {
          create: {
            slug: p.key,
            profession: p.profession,
            title: p.title,
            workplace: p.workplace,
            city: p.city,
            specialties: p.specialties,
            languages: p.languages,
            bio: markdownToDoc(p.bio) as unknown as Prisma.InputJsonValue,
            visible: true,
            termsAcceptedAt: new Date(),
          },
        },
      },
    });
    ids.set(p.key, id);
  }
  return ids;
}

async function seedDemoArticles(authors: Map<string, string>) {
  const dir = path.join(here, "seed-content/demo-articles");
  const files = readdirSync(dir)
    .filter((f) => f.endsWith(".md"))
    .sort();
  let created = 0;
  for (const [i, file] of files.entries()) {
    const slug = file.replace(/\.md$/, "");
    if (await db.article.findUnique({ where: { slug }, select: { id: true } })) continue;
    const { title, summary, body, meta } = readMarkdown(path.join(dir, file));
    const authorId = authors.get(meta.author ?? "");
    if (!authorId) throw new Error(`Unknown demo author in ${file}`);
    const content = markdownToDoc(body);
    const category = meta.category
      ? await db.category.findUnique({ where: { slug: meta.category }, select: { id: true } })
      : null;
    const tagSlugs = (meta.tags ?? "")
      .split(",")
      .map((t) => t.trim())
      .filter(Boolean);
    const tags = await db.tag.findMany({ where: { slug: { in: tagSlugs } }, select: { id: true } });
    // Stagger dates so sorting is visible locally.
    const publishedAt = new Date(Date.now() - (files.length - i) * 86_400_000);
    await db.$transaction(async (tx) => {
      const article = await tx.article.create({
        data: {
          slug,
          authorId,
          categoryId: category?.id,
          status: "PUBLISHED",
          publishedAt,
          featured: meta.featured === "true",
          tags: { create: tags.map((t) => ({ tagId: t.id })) },
        },
      });
      const revision = await tx.articleRevision.create({
        data: {
          articleId: article.id,
          version: 1,
          title,
          summary,
          content: content as unknown as Prisma.InputJsonValue,
          wordCount: wordCount(docToPlainText(content)),
          rightsConfirmed: true,
          consentConfirmed: true,
          lockedAt: publishedAt,
          createdById: authorId,
          references: { create: PLACEHOLDER_REFERENCES },
        },
      });
      await tx.article.update({
        where: { id: article.id },
        data: { publishedRevisionId: revision.id },
      });
      await indexArticle(tx, article.id, { title, summary, content });
    });
    created++;
  }
  console.log(`✓ demo articles (${created} created)`);
}

async function seedDemoContent() {
  const authors = await seedDemoProfessionals();
  console.log(`✓ demo professionals (${authors.size})`);
  await seedDemoArticles(authors);
}

async function main() {
  await seedSettings();
  await seedAdmin();
  await seedTaxonomy();
  await seedPages();
  await seedFaq();
  await backfillPageSearch();
  if (demo) await seedDemoContent();
}

main()
  .catch((err: unknown) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
