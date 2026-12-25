import "./globals.css";

import type { Metadata, Viewport } from "next";
import { Inter, Source_Serif_4 } from "next/font/google";
import { headers } from "next/headers";
import { NextIntlClientProvider } from "next-intl";
import { getTranslations } from "next-intl/server";
import { Toaster } from "sonner";

import { themeInitScript } from "@/components/layout/theme-script";
import { env } from "@/env";
import { RSS_ALTERNATE } from "@/lib/seo";
import { getSettings } from "@/server/settings";

// "subsets" only selects what is preloaded. "latin" covers Norwegian; browsers still fetch the
// latin-ext files by unicode-range when a page needs them (for example names in references).
const inter = Inter({ subsets: ["latin"], variable: "--font-inter", display: "swap" });
const sourceSerif = Source_Serif_4({
  subsets: ["latin"],
  variable: "--font-source-serif",
  display: "swap",
});

export async function generateMetadata(): Promise<Metadata> {
  const site = await getSettings("site");
  const t = await getTranslations("site");
  return {
    metadataBase: new URL(env.APP_URL),
    title: { default: `${site.name} – ${site.tagline}`, template: `%s | ${site.name}` },
    description: site.seoDefaultDescription || t("description"),
    applicationName: site.name,
    openGraph: { type: "website", locale: "nb_NO", siteName: site.name },
    twitter: { card: "summary_large_image" },
    alternates: { types: RSS_ALTERNATE },
    formatDetection: { telephone: false },
  };
}

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#fafaf7" },
    { media: "(prefers-color-scheme: dark)", color: "#0e1514" },
  ],
};

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const nonce = (await headers()).get("x-nonce") ?? undefined;
  return (
    <html
      lang="nb"
      className={`${inter.variable} ${sourceSerif.variable}`}
      suppressHydrationWarning
    >
      <head>
        <script nonce={nonce} dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body className="flex min-h-dvh flex-col">
        <NextIntlClientProvider>
          {children}
          <Toaster position="bottom-center" richColors closeButton />
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
