import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations } from "next-intl/server";

import { Breadcrumbs } from "@/components/content/breadcrumbs";
import { TopicIcon } from "@/components/layout/topic-icon";
import { Container } from "@/components/ui/container";
import { pageMetadata } from "@/lib/seo";
import { recordView } from "@/server/analytics";
import { getPublishedPages } from "@/server/queries/pages";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("knowledge");
  return pageMetadata({ title: t("title"), description: t("lead"), path: "/kunnskap" });
}

export default async function KnowledgePage() {
  const [t, topics] = await Promise.all([getTranslations("knowledge"), getPublishedPages("TOPIC")]);
  await recordView("/kunnskap");
  return (
    <Container className="py-10">
      <Breadcrumbs items={[{ name: t("title"), href: "/kunnskap" }]} />
      <header className="mb-10 max-w-3xl">
        <h1 className="text-3xl md:text-4xl">{t("title")}</h1>
        <p className="mt-4 text-xl text-muted-foreground">{t("lead")}</p>
      </header>
      {topics.length === 0 ? (
        <p className="rounded-xl border border-dashed border-border p-8 text-center text-muted-foreground">
          {t("empty")}
        </p>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {topics.map((topic) => (
            <li key={topic.slug}>
              <Link
                href={`/kunnskap/${topic.slug}`}
                className="group flex h-full gap-4 rounded-xl border border-border bg-surface p-6 text-foreground no-underline shadow-soft hover:border-primary"
              >
                <TopicIcon
                  name={topic.icon ?? undefined}
                  className="mt-1 size-7 shrink-0 text-primary"
                />
                <span>
                  <span className="block text-lg font-semibold group-hover:underline">
                    {topic.title}
                  </span>
                  <span className="mt-2 block text-muted-foreground">{topic.summary}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Container>
  );
}
