import type { Metadata } from "next";
import { absoluteUrl, site } from "./site";
import { demoServiceAreas } from "@/content/demo";

/** Per-route metadata with canonical and en-NG hreflang. Descriptions must stay under 160 characters. */
export function pageMetadata({
  title,
  description,
  path,
  noindex,
}: {
  title?: string;
  description: string;
  path: string;
  noindex?: boolean;
}): Metadata {
  if (description.length >= 160) throw new Error(`Description for ${path} is ${description.length} chars; keep under 160`);
  const url = absoluteUrl(path);
  return {
    ...(title ? { title } : {}),
    description,
    alternates: { canonical: url, languages: { "en-NG": url, "x-default": url } },
    openGraph: { url, title: title ? `${title} | ThelmaSays` : "Thelma Benson | ThelmaSays", description, locale: "en_NG", siteName: "ThelmaSays", type: "website" },
    twitter: { card: "summary_large_image", title: title ? `${title} | ThelmaSays` : "Thelma Benson | ThelmaSays", description },
    ...(noindex ? { robots: { index: false, follow: true } } : {}),
  };
}

const ORG_ID = `${site.url}/#organization`;
const PERSON_ID = `${site.url}/#thelma`;
const WEBSITE_ID = `${site.url}/#website`;

export const ld = {
  organization: () => ({
    "@context": "https://schema.org",
    "@type": "Organization",
    "@id": ORG_ID,
    name: site.name,
    url: site.url,
    logo: absoluteUrl("/icon.png"),
    founder: { "@id": PERSON_ID },
    address: { "@type": "PostalAddress", addressLocality: site.city, addressRegion: site.region, addressCountry: site.country },
    email: site.email,
    contactPoint: { "@type": "ContactPoint", contactType: "customer service", email: site.email, telephone: site.whatsapp, areaServed: "NG", availableLanguage: "en" },
    ...(site.social.length ? { sameAs: site.social.map((s) => s.href) } : {}),
  }),
  website: () => ({
    "@context": "https://schema.org",
    "@type": "WebSite",
    "@id": WEBSITE_ID,
    url: site.url,
    name: site.name,
    inLanguage: "en-NG",
    publisher: { "@id": ORG_ID },
    potentialAction: {
      "@type": "SearchAction",
      target: { "@type": "EntryPoint", urlTemplate: `${site.url}/insights?q={search_term_string}` },
      "query-input": "required name=search_term_string",
    },
  }),
  person: () => ({
    "@context": "https://schema.org",
    "@type": "Person",
    "@id": PERSON_ID,
    name: site.person,
    url: absoluteUrl("/about"),
    jobTitle: "Entrepreneur, speaker and host",
    worksFor: { "@id": ORG_ID },
    homeLocation: { "@type": "Place", name: `${site.city}, Nigeria` },
    knowsAbout: ["Public speaking", "Event hosting", "Business coaching", "Recruitment", "Women's leadership"],
  }),
  service: (s: { name: string; description: string; path: string; serviceType: string }) => ({
    "@context": "https://schema.org",
    "@type": "Service",
    name: s.name,
    description: s.description,
    serviceType: s.serviceType,
    url: absoluteUrl(s.path),
    provider: { "@id": PERSON_ID },
    areaServed: { "@type": "Country", name: "Nigeria" },
  }),
  /** Crystal Clean local SEO. Service areas come from config (demo list until D4). No price, no phone until confirmed. */
  localBusiness: () => ({
    "@context": "https://schema.org",
    "@type": "HouseCleaningService",
    "@id": `${site.url}/services/crystal-clean#business`,
    name: "Crystal Clean by ThelmaSays",
    url: absoluteUrl("/services/crystal-clean"),
    parentOrganization: { "@id": ORG_ID },
    address: { "@type": "PostalAddress", addressLocality: site.city, addressRegion: site.region, addressCountry: site.country },
    areaServed: demoServiceAreas.map((name) => ({ "@type": "AdministrativeArea", name: `${name}, ${site.region}` })),
  }),
  /** WEB-008 Article. Demo articles are noindex and carry no author Person. */
  article: (a: { title: string; description: string; path: string; image: string | null; publishedAt: Date; updatedAt: Date; author: string }) => ({
    "@context": "https://schema.org",
    "@type": "Article",
    headline: a.title,
    description: a.description,
    url: absoluteUrl(a.path),
    mainEntityOfPage: absoluteUrl(a.path),
    ...(a.image ? { image: [absoluteUrl(a.image)] } : {}),
    datePublished: a.publishedAt.toISOString(),
    dateModified: a.updatedAt.toISOString(),
    author: a.author === site.person ? { "@id": PERSON_ID } : { "@type": "Organization", "@id": ORG_ID },
    publisher: { "@id": ORG_ID },
    inLanguage: "en-NG",
  }),
  breadcrumbs: (items: { name: string; path: string }[]) => ({
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((it, i) => ({ "@type": "ListItem", position: i + 1, name: it.name, item: absoluteUrl(it.path) })),
  }),
};
