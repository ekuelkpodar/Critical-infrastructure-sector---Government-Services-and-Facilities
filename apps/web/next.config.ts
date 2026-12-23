import type { NextConfig } from "next";

const API = process.env.ATLAS_API_URL ?? "http://127.0.0.1:8000";
const SECTOR = "/sectors/government-services-and-facilities";
const ALIASES = ["government-facilities", "government-facilities-sector", "government-services-facilities"];
const dev = process.env.NODE_ENV !== "production";

// The map library starts a blob worker, which is allowed narrowly. Only the development server needs eval.
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${dev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self' data:",
  "connect-src 'self'",
  "worker-src 'self' blob:",
  "child-src blob:",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "object-src 'none'",
].join("; ");

const config: NextConfig = {
  distDir: process.env.ATLAS_DIST_DIR ?? ".next",
  transpilePackages: ["@atlas/ui", "@atlas/visualizations", "@atlas/types"],
  poweredByHeader: false,
  async rewrites() {
    return [
      { source: "/api/:path*", destination: `${API}/api/:path*` },
      // Canonical sector entry: the same pages, records and database as the site root.
      { source: SECTOR, destination: "/" },
      { source: `${SECTOR}/:path*`, destination: "/:path*" },
    ];
  },
  async redirects() {
    // Older names of the sector lead to the canonical entry. No records are duplicated.
    return ALIASES.flatMap((a) => [
      { source: `/sectors/${a}`, destination: SECTOR, permanent: true },
      { source: `/sectors/${a}/:path*`, destination: `${SECTOR}/:path*`, permanent: true },
    ]);
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "Content-Security-Policy", value: csp },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
        ],
      },
      // Private areas must never be indexed or cached by shared caches.
      ...["", SECTOR].flatMap((base) => ["", "/:path*"].map((rest) => ({
        source: `${base}/:area(assessment|account|admin)${rest}`,
        headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }, { key: "Cache-Control", value: "no-store" }],
      }))),
    ];
  },
};

export default config;
