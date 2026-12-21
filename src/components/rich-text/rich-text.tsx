import { getTranslations } from "next-intl/server";
import type * as React from "react";

import { Callout } from "@/components/ui/callout";
import { extractHeadings, inlineText } from "@/lib/editor/analyze";
import type { BlockNode, DocNode, InlineNode, Mark } from "@/lib/editor/schema";
import type { MediaMap, RenderImage } from "@/lib/media-variants";
import { cn } from "@/lib/utils";

import { EmbedConsent } from "./embed-consent";

/**
 * Allowlist renderer for validated editor documents. It never emits raw HTML: every node
 * type maps to a React element, so text is always escaped and only known attributes reach
 * the DOM. Unknown node types (which validation already rejects) render nothing.
 */

type Labels = {
  callout: Record<"info" | "warning" | "tip", string>;
  citation: (n: number) => string;
  tableRegion: string;
};

type Ctx = {
  labels: Labels;
  media: MediaMap;
  /** refKey → displayed number. */
  citations: ReadonlyMap<string, number>;
  /** Heading ids in document order (same algorithm as the table of contents). */
  headingIds: string[];
  headingIndex: number;
  /** Count of citation markers per number, for unique back-link targets. */
  citationUses: Map<number, number>;
};

function isExternal(href: string) {
  return /^https?:\/\//.test(href);
}

function applyMark(mark: Mark, child: React.ReactNode, key: string): React.ReactNode {
  switch (mark.type) {
    case "bold":
      return <strong key={key}>{child}</strong>;
    case "italic":
      return <em key={key}>{child}</em>;
    case "underline":
      return <u key={key}>{child}</u>;
    case "link":
      return (
        <a
          key={key}
          href={mark.attrs.href}
          {...(isExternal(mark.attrs.href) ? { rel: "noopener noreferrer" } : {})}
        >
          {child}
        </a>
      );
  }
}

function renderInline(
  nodes: InlineNode[] | undefined,
  ctx: Ctx,
  prefix: string,
): React.ReactNode[] {
  return (nodes ?? []).map((node, i) => {
    const key = `${prefix}-${i}`;
    if (node.type === "hardBreak") return <br key={key} />;
    if (node.type === "citation") {
      const n = ctx.citations.get(node.attrs.refKey);
      if (!n) return null;
      const use = (ctx.citationUses.get(n) ?? 0) + 1;
      ctx.citationUses.set(n, use);
      return (
        <sup key={key} className="citation">
          <a
            href={`#kilde-${n}`}
            id={`kildehenvisning-${n}-${use}`}
            aria-label={ctx.labels.citation(n)}
          >
            [{n}]
          </a>
        </sup>
      );
    }
    let out: React.ReactNode = node.text;
    (node.marks ?? []).forEach((m, mi) => {
      out = applyMark(m, out, `${key}-m${mi}`);
    });
    return out;
  });
}

function Figure({
  image,
  attrs,
}: {
  image: RenderImage;
  attrs: { alt: string; decorative: boolean; caption?: string };
}) {
  return (
    <>
      <picture>
        {image.sources.map((s) => (
          <source
            key={s.type}
            type={s.type}
            srcSet={s.srcSet}
            sizes="(min-width: 1024px) 768px, 100vw"
          />
        ))}
        <img
          src={image.src}
          alt={attrs.decorative ? "" : attrs.alt || image.alt}
          width={image.width}
          height={image.height}
          loading="lazy"
          decoding="async"
          className="h-auto w-full rounded-xl bg-surface-sunken"
          style={
            image.blurDataUrl
              ? { backgroundImage: `url(${image.blurDataUrl})`, backgroundSize: "cover" }
              : undefined
          }
        />
      </picture>
      {attrs.caption && <figcaption>{attrs.caption}</figcaption>}
    </>
  );
}

const ALIGN = {
  center: "mx-auto",
  wide: "lg:-mx-16",
  left: "sm:float-left sm:mr-6 sm:w-1/2",
  right: "sm:float-right sm:ml-6 sm:w-1/2",
} as const;

function renderBlock(node: BlockNode, ctx: Ctx, key: string): React.ReactNode {
  switch (node.type) {
    case "paragraph":
      return <p key={key}>{renderInline(node.content, ctx, key)}</p>;
    case "heading": {
      const Tag = `h${node.attrs.level}` as const;
      const hasText = inlineText(node.content).trim().length > 0;
      const id = hasText ? ctx.headingIds[ctx.headingIndex++] : undefined;
      return (
        <Tag key={key} id={id} className="scroll-mt-24">
          {renderInline(node.content, ctx, key)}
        </Tag>
      );
    }
    case "bulletList":
      return (
        <ul key={key}>
          {node.content.map((li, i) => (
            <li key={i}>{renderBlocks(li.content, ctx, `${key}-${i}`)}</li>
          ))}
        </ul>
      );
    case "orderedList":
      return (
        <ol key={key} start={node.attrs?.start}>
          {node.content.map((li, i) => (
            <li key={i}>{renderBlocks(li.content, ctx, `${key}-${i}`)}</li>
          ))}
        </ol>
      );
    case "blockquote":
      return <blockquote key={key}>{renderBlocks(node.content, ctx, key)}</blockquote>;
    case "callout":
      return (
        <Callout
          key={key}
          variant={node.attrs.variant}
          label={ctx.labels.callout[node.attrs.variant]}
        >
          {renderBlocks(node.content, ctx, key)}
        </Callout>
      );
    case "horizontalRule":
      return <hr key={key} />;
    case "table":
      return (
        <div
          key={key}
          role="region"
          aria-label={ctx.labels.tableRegion}
          tabIndex={0}
          className="not-prose my-6 overflow-x-auto rounded-xl border border-border"
        >
          <table className="w-full text-left text-base">
            <tbody>
              {node.content.map((row, ri) => (
                <tr key={ri} className="border-b border-border last:border-0">
                  {row.content.map((cell, ci) => {
                    const Cell = cell.type === "tableHeader" ? "th" : "td";
                    return (
                      <Cell
                        key={ci}
                        colSpan={cell.attrs?.colspan}
                        rowSpan={cell.attrs?.rowspan}
                        scope={cell.type === "tableHeader" ? (ri === 0 ? "col" : "row") : undefined}
                        className={cn(
                          "p-3 align-top [&>*+*]:mt-2",
                          cell.type === "tableHeader" && "bg-surface-sunken font-semibold",
                        )}
                      >
                        {renderBlocks(cell.content, ctx, `${key}-${ri}-${ci}`)}
                      </Cell>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    case "image": {
      const image = ctx.media.get(node.attrs.mediaId);
      if (image?.kind !== "IMAGE") return null;
      return (
        <figure key={key} className={cn("my-8", ALIGN[node.attrs.align])}>
          <Figure image={image} attrs={node.attrs} />
        </figure>
      );
    }
    case "gallery": {
      const items = node.attrs.items
        .map((a) => ({ a, img: ctx.media.get(a.mediaId) }))
        .filter(
          (x): x is { a: (typeof node.attrs.items)[number]; img: RenderImage } =>
            x.img?.kind === "IMAGE",
        );
      if (items.length === 0) return null;
      return (
        <figure key={key} className="not-prose my-8">
          <ul className="grid grid-cols-2 gap-3 md:grid-cols-3">
            {items.map(({ a, img }, i) => (
              <li key={i}>
                <figure className="text-sm text-muted-foreground [&_figcaption]:mt-1">
                  <Figure image={img} attrs={a} />
                </figure>
              </li>
            ))}
          </ul>
          {node.attrs.caption && (
            <figcaption className="mt-2 text-sm text-muted-foreground">
              {node.attrs.caption}
            </figcaption>
          )}
        </figure>
      );
    }
    case "video": {
      const video = ctx.media.get(node.attrs.mediaId);
      if (video?.kind !== "VIDEO") return null;
      const captions = node.attrs.captionsMediaId
        ? ctx.media.get(node.attrs.captionsMediaId)
        : undefined;
      return (
        <figure key={key} className="my-8">
          <video
            controls
            preload="metadata"
            poster={video.poster ?? undefined}
            className="aspect-video w-full rounded-xl bg-black"
            aria-label={node.attrs.title}
          >
            {video.sources.map((s) => (
              <source key={s.src} src={s.src} type={s.type} />
            ))}
            {captions?.kind === "CAPTION" && (
              <track kind="captions" src={captions.src} srcLang="nb" label="Norsk" default />
            )}
          </video>
          {node.attrs.caption && <figcaption>{node.attrs.caption}</figcaption>}
        </figure>
      );
    }
    case "embed":
      return (
        <div key={key} className="not-prose my-8">
          <EmbedConsent
            provider={node.attrs.provider}
            videoId={node.attrs.videoId}
            title={node.attrs.title}
            start={node.attrs.start}
          />
        </div>
      );
    default:
      return null;
  }
}

function renderBlocks(nodes: BlockNode[], ctx: Ctx, prefix: string): React.ReactNode[] {
  return nodes.map((n, i) => renderBlock(n, ctx, `${prefix}-${i}`));
}

export async function RichText({
  doc,
  media = new Map(),
  citations = new Map(),
  className,
}: {
  doc: DocNode;
  media?: MediaMap;
  citations?: ReadonlyMap<string, number>;
  className?: string;
}) {
  const t = await getTranslations("content");
  const ctx: Ctx = {
    labels: {
      callout: { info: t("callout.info"), warning: t("callout.warning"), tip: t("callout.tip") },
      citation: (n) => t("citationLabel", { n }),
      tableRegion: t("tableRegion"),
    },
    media,
    citations,
    headingIds: extractHeadings(doc).map((h) => h.id),
    headingIndex: 0,
    citationUses: new Map(),
  };
  return (
    <div className={cn("article-prose", className)}>{renderBlocks(doc.content, ctx, "b")}</div>
  );
}
