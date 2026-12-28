import { networkInterfaces } from "node:os";
import type { NextConfig } from "next";

const isDev = process.env.NODE_ENV !== "production";

/**
 * Content Security Policy. Every browser request is same-origin: payments leave by full-page redirect,
 * Supabase is only called from the server, fonts are self-hosted. The one third-party frame is the
 * YouTube player, loaded only after a visitor presses play.
 * Scripts allow 'unsafe-inline' because Next.js inlines its bootstrap; a nonce would force every page to render
 * dynamically. External script hosts stay blocked, which is the main protection.
 */
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self' data:",
  `connect-src 'self'${isDev ? " ws: wss:" : ""}`,
  "media-src 'self' blob:",
  "frame-src https://www.youtube-nocookie.com",
  "worker-src 'self'",
  "manifest-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ");

const securityHeaders = [
  { key: "Content-Security-Policy", value: csp },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
];

// Staging must never be indexed (demo content). Set STAGING_NOINDEX=1 on staging deployments.
const stagingNoindex = process.env.STAGING_NOINDEX === "1" ? [{ key: "X-Robots-Tag", value: "noindex, nofollow" }] : [];

// `next dev` only trusts localhost. Without its dev connection React never starts, so opening the site at
// 127.0.0.1 or from a phone on the same Wi-Fi left everything below the hero blank. Trust this machine's own addresses only.
const ownAddresses = () => [
  "127.0.0.1",
  ...Object.values(networkInterfaces())
    .flatMap((list) => list ?? [])
    .filter((a) => a.family === "IPv4" && !a.internal)
    .map((a) => a.address),
];

const config: NextConfig = {
  ...(isDev ? { allowedDevOrigins: ownAddresses() } : {}),
  experimental: { serverActions: { bodySizeLimit: "6mb" } },
  reactStrictMode: true,
  poweredByHeader: false,
  images: { formats: ["image/avif", "image/webp"] },
  async headers() {
    return [
      { source: "/:path*", headers: [...securityHeaders, ...stagingNoindex] },
      {
        source: "/sw.js",
        headers: [
          { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
          { key: "Service-Worker-Allowed", value: "/admin" },
        ],
      },
      {
        source: "/admin/:path*",
        headers: [
          { key: "X-Robots-Tag", value: "noindex, nofollow" },
          // The event door scanner (EVT-102) needs the camera. Same origin only; everywhere else it stays off.
          { key: "Permissions-Policy", value: "camera=(self), microphone=(), geolocation=()" },
        ],
      },
      { source: "/design/:path*", headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }] },
    ];
  },
};

export default config;
