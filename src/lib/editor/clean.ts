/**
 * TipTap serialises unset attributes as `null` and adds editor-only attributes (column widths,
 * list types). The stored schema uses optional fields, so nulls are dropped before saving; the
 * Zod schema then strips anything it does not know.
 */
export function cleanEditorJson(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(cleanEditorJson);
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value)) {
      if (v === null || v === undefined) continue;
      out[k] = cleanEditorJson(v);
    }
    return out;
  }
  return value;
}

/** YouTube/Vimeo links → provider + id. Anything else returns null (no other embeds exist). */
export function parseEmbedUrl(
  input: string,
): { provider: "youtube" | "vimeo"; videoId: string; start?: number } | null {
  let url: URL;
  try {
    url = new URL(input.trim());
  } catch {
    return null;
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return null;
  const host = url.hostname.replace(/^(www\.|m\.)/, "");
  const t = url.searchParams.get("t") ?? url.searchParams.get("start");
  const start = t && /^\d+s?$/.test(t) ? Number.parseInt(t, 10) : undefined;
  let id: string | undefined;
  if (host === "youtu.be") id = url.pathname.slice(1);
  else if (host === "youtube.com" || host === "youtube-nocookie.com") {
    id =
      url.pathname === "/watch"
        ? (url.searchParams.get("v") ?? undefined)
        : /^\/(?:embed|shorts|live)\/([^/]+)/.exec(url.pathname)?.[1];
  } else if (host === "vimeo.com" || host === "player.vimeo.com") {
    const vimeo = /^\/(?:video\/)?(\d{6,12})/.exec(url.pathname)?.[1];
    return vimeo ? { provider: "vimeo", videoId: vimeo } : null;
  }
  return id && /^[A-Za-z0-9_-]{11}$/.test(id)
    ? { provider: "youtube", videoId: id, ...(start ? { start } : {}) }
    : null;
}
