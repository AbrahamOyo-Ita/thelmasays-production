export const site = {
  name: "ThelmaSays",
  legalName: "ThelmaSays",
  person: "Thelma Benson",
  url: (process.env.NEXT_PUBLIC_SITE_URL ?? "https://thelmasays.com").replace(/\/$/, ""),
  locale: "en-NG",
  city: "Calabar",
  region: "Cross River",
  country: "NG",
  /** D-078: the business inbox and WhatsApp line. Set in the environment; these are the confirmed defaults. */
  email: (process.env.NEXT_PUBLIC_CONTACT_EMAIL || "thelmasaysproductions@gmail.com").trim(),
  whatsapp: (process.env.NEXT_PUBLIC_WHATSAPP || "+2347069392732").trim(),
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

/** +2347069392732 shown as +234 706 939 2732. */
export function displayPhone(e164: string): string {
  const d = e164.replace(/\D/g, "");
  return d.startsWith("234") && d.length === 13 ? `+234 ${d.slice(3, 6)} ${d.slice(6, 9)} ${d.slice(9)}` : e164;
}

/** Opens the visitor's own mail app with the subject and message filled in. */
export function mailtoLink(subject: string, body: string, to: string = site.email): string {
  return `mailto:${to}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

/** Opens WhatsApp with the message typed in: to the business line, or to a customer's number from the admin. */
export function whatsappLink(text: string, to: string = site.whatsapp): string {
  const base = to ? `https://wa.me/${to.replace(/\D/g, "")}` : "https://wa.me/";
  return `${base}?text=${encodeURIComponent(text)}`;
}
