"use client";

import { Play } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";

import { useLocalStorageValue, writeLocalStorage } from "@/lib/use-local-storage";

/** Same key the cookie page describes: remembered in localStorage only, never sent to us. */
export const EMBED_CONSENT_KEY = "kh-embed-consent";

function embedSrc(provider: "youtube" | "vimeo", videoId: string, start?: number): string {
  if (provider === "youtube") {
    const params = new URLSearchParams({ rel: "0", autoplay: "1" });
    if (start) params.set("start", String(start));
    return `https://www.youtube-nocookie.com/embed/${videoId}?${params.toString()}`;
  }
  const params = new URLSearchParams({ dnt: "1", autoplay: "1" });
  return `https://player.vimeo.com/video/${videoId}?${params.toString()}${start ? `#t=${start}s` : ""}`;
}

/**
 * Click-to-load wrapper for third-party video. Nothing is requested from the provider
 * until the visitor agrees, either here or earlier (remembered on this device).
 */
export function EmbedConsent({
  provider,
  videoId,
  title,
  start,
}: {
  provider: "youtube" | "vimeo";
  videoId: string;
  title: string;
  start?: number;
}) {
  const t = useTranslations("content.embed");
  const consented = useLocalStorageValue(EMBED_CONSENT_KEY) === "1";
  const [clicked, setClicked] = useState(false);
  const [remember, setRemember] = useState(false);
  const loaded = clicked || consented;
  const providerName = provider === "youtube" ? "YouTube" : "Vimeo";

  if (loaded) {
    return (
      <iframe
        src={embedSrc(provider, videoId, start)}
        title={title}
        className="aspect-video w-full rounded-xl border-0"
        allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
        referrerPolicy="strict-origin-when-cross-origin"
        loading="lazy"
      />
    );
  }

  return (
    <div className="flex aspect-video w-full flex-col items-center justify-center gap-4 rounded-xl border border-border bg-surface-sunken p-6 text-center">
      <p className="font-semibold">{title}</p>
      <p className="max-w-md text-sm text-muted-foreground">
        {t("notice", { provider: providerName })}
      </p>
      <button
        type="button"
        onClick={() => {
          if (remember) writeLocalStorage(EMBED_CONSENT_KEY, "1");
          setClicked(true);
        }}
        className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-primary px-5 font-semibold text-primary-foreground"
      >
        <Play aria-hidden="true" className="size-4" />
        {t("load", { provider: providerName })}
      </button>
      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={remember}
          onChange={(e) => setRemember(e.target.checked)}
          className="size-4"
        />
        {t("remember")}
      </label>
    </div>
  );
}
