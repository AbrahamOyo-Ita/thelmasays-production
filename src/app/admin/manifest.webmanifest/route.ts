/** ADM-001 (with D-013 scope). */
export const dynamic = "force-static";

export function GET() {
  const manifest = {
    id: "/admin",
    name: "ThelmaSays Business",
    short_name: "ThelmaSays",
    description: "Run every ThelmaSays business from your phone.",
    start_url: "/admin",
    scope: "/admin",
    display: "standalone",
    orientation: "portrait",
    background_color: "#FAF8F9",
    theme_color: "#3F0B1C",
    categories: ["business", "productivity"],
    icons: [
      { src: "/admin/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/admin/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/admin/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    // Long-press the app icon (D-064).
    shortcuts: [
      { name: "Today", url: "/admin", icons: [{ src: "/admin/icons/icon-192.png", sizes: "192x192" }] },
      { name: "Inbox", url: "/admin/inbox", icons: [{ src: "/admin/icons/icon-192.png", sizes: "192x192" }] },
      { name: "Enquiries", url: "/admin/enquiries", icons: [{ src: "/admin/icons/icon-192.png", sizes: "192x192" }] },
      { name: "Calendar", url: "/admin/calendar", icons: [{ src: "/admin/icons/icon-192.png", sizes: "192x192" }] },
    ],
  };
  return new Response(JSON.stringify(manifest), { headers: { "Content-Type": "application/manifest+json", "Cache-Control": "public, max-age=3600" } });
}
