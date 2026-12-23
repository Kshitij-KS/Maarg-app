import path from "node:path";
import { fileURLToPath } from "node:url";
import type { NextConfig } from "next";

import { contentPolicy } from "./lib/csp";

const here = path.dirname(fileURLToPath(import.meta.url));

/**
 * Lock tracing to *this* app directory. If a parent folder (e.g. user home) has
 * another package-lock.json, Next may pick the wrong root and webpack chunks break at runtime
 * (e.g. "Cannot find module './611.js'").
 */
const nextConfig: NextConfig = {
  reactStrictMode: true,
  outputFileTracingRoot: here,
  poweredByHeader: false,
  // Repeat visits on a slow connection shouldn't download places and records again.
  headers: async () => [
    {
      source: "/:path*",
      headers: [
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "X-Frame-Options", value: "DENY" },
        { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
        { key: "Permissions-Policy", value: "geolocation=(self), camera=(self), microphone=(), payment=(), usb=()" },
      ],
    },
    // Development needs eval and a live socket. The portal's stricter policy is in middleware.ts.
    ...(process.env.NODE_ENV === "production"
      ? [{ source: "/((?!portal).*)", headers: [{ key: "Content-Security-Policy", value: contentPolicy() }] }]
      : []),
    { source: "/sw.js", headers: [{ key: "Cache-Control", value: "no-cache" }] },
    {
      source: "/:folder(places|data)/:file*",
      headers: [{ key: "Cache-Control", value: "public, max-age=3600, stale-while-revalidate=604800" }],
    },
  ],
};

export default nextConfig;
