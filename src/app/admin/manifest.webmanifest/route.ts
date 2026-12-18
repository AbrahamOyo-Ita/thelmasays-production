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
    background_color: "#FFFFFF",
    theme_color: "#3F0B1C",
    categories: ["business", "productivity"],
    icons: [
      { src: "/admin/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/admin/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/admin/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [{ name: "Today", url: "/admin", icons: [{ src: "/admin/icons/icon-192.png", sizes: "192x192" }] }],
  };
  return new Response(JSON.stringify(manifest), { headers: { "Content-Type": "application/manifest+json", "Cache-Control": "public, max-age=3600" } });
}
