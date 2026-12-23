import type { Metadata, Viewport } from "next";
import { Suspense, type ReactNode } from "react";
import "./globals.css";
import { Providers } from "@/components/Providers";
import { Shell } from "@/components/Shell";
import { SITE } from "@/lib/api";

// Pages render on request from the API (responses are cached for 30 seconds). Nothing is baked in at build time,
// so the image builds without a running API and never ships a stale statistic.
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  metadataBase: new URL(SITE.url),
  title: { default: `${SITE.name} — ${SITE.org}`, template: `%s · ${SITE.name}` },
  description: `${SITE.tagline}. An educational, research and resilience platform built from public, aggregated data.`,
  applicationName: SITE.name,
  openGraph: { type: "website", siteName: SITE.name, title: SITE.name, description: SITE.tagline },
  twitter: { card: "summary", title: SITE.name, description: SITE.tagline },
};
export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: [{ media: "(prefers-color-scheme: light)", color: "#ffffff" }, { media: "(prefers-color-scheme: dark)", color: "#0a111e" }] };

const themeInit = `(function(){try{var t=localStorage.getItem('atlas.theme');if(!t){t=window.matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light'}document.documentElement.dataset.theme=t}catch(e){}})()`;

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head><script dangerouslySetInnerHTML={{ __html: themeInit }} /></head>
      <body>
        <Providers><Suspense><Shell>{children}</Shell></Suspense></Providers>
      </body>
    </html>
  );
}
