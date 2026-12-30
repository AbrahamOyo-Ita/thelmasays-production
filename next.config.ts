import { networkInterfaces } from "node:os";
import type { NextConfig } from "next";
import { withSentryConfig } from "@sentry/nextjs/config";

const isDev = process.env.NODE_ENV !== "production";

/**
 * Content Security Policy. Every browser request is same-origin: payments leave by full-page redirect,
 * Supabase is called from the server, except Storage for media (WEB-015); fonts are self-hosted. Third-party frames
 * are the YouTube, TikTok and Facebook players, loaded only after a visitor presses play.
 * Scripts allow 'unsafe-inline' because Next.js inlines its bootstrap; a nonce would force every page to render
 * dynamically. External script hosts stay blocked, which is the main protection.
 */
// WEB-015: the media library serves uploads from Supabase Storage, and admins upload straight to a signed Storage URL.
const storageOrigin = (() => {
  try {
    return new URL(process.env.NEXT_PUBLIC_SUPABASE_URL ?? "").origin;
  } catch {
    return "";
  }
})();
const storage = storageOrigin ? ` ${storageOrigin}` : "";

const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  `img-src 'self' data: blob: https://i.ytimg.com${storage}`,
  "font-src 'self' data:",
  `connect-src 'self'${storage}${isDev ? " ws: wss:" : ""}`,
  `media-src 'self' blob:${storage}`,
  "frame-src https://www.youtube-nocookie.com https://www.tiktok.com https://www.facebook.com",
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
  experimental: {
    serverActions: { bodySizeLimit: "6mb" },
    // Readable server stack traces in Sentry: scripts/upload-sourcemaps.mjs sends these maps after the build (D-076).
    ...(process.env.SENTRY_AUTH_TOKEN ? { serverSourceMaps: true } : {}),
  },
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
          // The event door scanner (EVT-102) needs the camera, Messages (D-078) the microphone for voice notes. Same origin only.
          { key: "Permissions-Policy", value: "camera=(self), microphone=(self), geolocation=()" },
        ],
      },
      {
        // D-078: the visitor's chat records voice notes. Private to each visitor, so never indexed or cached.
        source: "/chat/:path*",
        headers: [
          { key: "X-Robots-Tag", value: "noindex, nofollow" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(self), geolocation=()" },
        ],
      },
      {
        source: "/chat",
        headers: [
          { key: "X-Robots-Tag", value: "noindex, nofollow" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(self), geolocation=()" },
        ],
      },
      // WEB-015 draft preview: framed only by this site's own admin, never indexed or cached. Later rules override the site-wide headers.
      {
        source: "/preview/:path*",
        headers: [
          { key: "Content-Security-Policy", value: csp.replace("frame-ancestors 'none'", "frame-ancestors 'self'") },
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          { key: "X-Robots-Tag", value: "noindex, nofollow" },
          { key: "Cache-Control", value: "private, no-store" },
        ],
      },
      { source: "/design/:path*", headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }] },
    ];
  },
};

/**
 * Server-only Sentry (D-076). `injectDebugIds: false` stops the plugin adding code to every browser chunk, which would
 * break the 150 KiB budget (D-075); server maps are uploaded by scripts/upload-sourcemaps.mjs instead.
 */
const withSentry = withSentryConfig(config, {
  org: "thr3creates",
  project: "thelmasays-production",
  silent: true,
  telemetry: false,
  sourcemaps: { injectDebugIds: false },
});
// The plugin also asks Next to print trace <meta> tags for a browser SDK. There is none, so leave them out of the HTML.
delete withSentry.experimental?.clientTraceMetadata;

export default withSentry;
