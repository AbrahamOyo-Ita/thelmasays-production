export const site = {
  name: "ThelmaSays",
  legalName: "ThelmaSays",
  person: "Thelma Benson",
  url: (process.env.NEXT_PUBLIC_SITE_URL ?? "https://thelmasays.com").replace(/\/$/, ""),
  locale: "en-NG",
  city: "Calabar",
  region: "Cross River",
  country: "NG",
  whatsapp: "" as string, // Q: Thelma's business WhatsApp number. Empty means wa.me opens contact picker.
  social: [] as { label: string; href: string }[], // Filled when Thelma confirms handles.
} as const;

export const primaryNav = [
  { label: "About", href: "/about" },
  { label: "Work with Thelma", href: "/work-with-thelma" },
  { label: "Services", href: "/services" },
  { label: "HerHaven", href: "/herhaven" },
  { label: "Jobs", href: "/jobs" },
  { label: "Insights", href: "/insights" },
] as const;

export function absoluteUrl(path = "/"): string {
  return `${site.url}${path.startsWith("/") ? path : `/${path}`}`;
}

export function whatsappLink(text: string): string {
  const base = site.whatsapp ? `https://wa.me/${site.whatsapp.replace(/\D/g, "")}` : "https://wa.me/";
  return `${base}?text=${encodeURIComponent(text)}`;
}
