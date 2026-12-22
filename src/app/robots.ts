import type { MetadataRoute } from "next";
import { site } from "@/lib/site";

/**
 * WEB-009: portals, admin, guest links and internal routes are disallowed.
 * Preview deployments are kept out of search by Vercel's own X-Robots-Tag: noindex header.
 */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{ userAgent: "*", allow: "/", disallow: ["/admin", "/admin/", "/design", "/api/", "/r/", "/checkout/", "/portal/", "/unsubscribe/", "/preview/"] }],
    sitemap: `${site.url}/sitemap.xml`,
    host: site.url,
  };
}
