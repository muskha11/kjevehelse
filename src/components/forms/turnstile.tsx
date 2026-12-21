"use client";

import Script from "next/script";

/**
 * Cloudflare Turnstile widget. Renders the hidden `cf-turnstile-response` input inside the form.
 * The script is loaded with the page's CSP nonce; the challenge runs in Cloudflare's iframe.
 */
export function Turnstile({ siteKey, nonce }: { siteKey: string; nonce?: string }) {
  return (
    <>
      <Script
        src="https://challenges.cloudflare.com/turnstile/v0/api.js"
        strategy="afterInteractive"
        nonce={nonce}
        async
        defer
      />
      <div
        className="cf-turnstile min-h-16"
        data-sitekey={siteKey}
        data-language="nb"
        data-theme="auto"
      />
    </>
  );
}
