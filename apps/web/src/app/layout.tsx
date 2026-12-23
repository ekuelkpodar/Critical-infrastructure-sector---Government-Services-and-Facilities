import type { Metadata, Viewport } from "next";
import { Suspense, type ReactNode } from "react";
import "./globals.css";
import { Providers } from "@/components/Providers";
import { Shell } from "@/components/Shell";
import { SITE, api } from "@/lib/api";

// Pages render on request from the API and responses are not cached, so a retraction takes effect at once.
// Nothing is baked in at build time: the image builds without a running API and never ships a stale statistic.
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  metadataBase: new URL(SITE.url),
  title: { default: `${SITE.name} — ${SITE.org}`, template: `%s · ${SITE.name}` },
  description: `${SITE.tagline}. An independent educational resource built from public, aggregated data.`,
  applicationName: SITE.name,
  openGraph: { type: "website", siteName: SITE.name, title: SITE.name, description: SITE.tagline },
  twitter: { card: "summary", title: SITE.name, description: SITE.tagline },
};
export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: [{ media: "(prefers-color-scheme: light)", color: "#ffffff" }, { media: "(prefers-color-scheme: dark)", color: "#0d1412" }] };

const themeInit = `(function(){try{var t=localStorage.getItem('atlas.theme');if(!t){t=window.matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light'}document.documentElement.dataset.theme=t}catch(e){}})()`;

export default async function RootLayout({ children }: { children: ReactNode }) {
  const status = await api<{ editorial_preview: boolean; message: string | null }>("/status").catch(() => null);
  return (
    <html lang="en" suppressHydrationWarning>
      <head><script dangerouslySetInnerHTML={{ __html: themeInit }} /></head>
      <body>
        <Providers><Suspense><Shell origin={SITE.url} preview={status?.editorial_preview ? status.message : null}>{children}</Shell></Suspense></Providers>
      </body>
    </html>
  );
}
