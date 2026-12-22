import Link from "next/link";
import { PageHero } from "@/components/public/page-hero";
import { pageMetadata } from "@/lib/seo";

export const metadata = pageMetadata({
  title: "Get in touch",
  description: "Tell us what you need help with and we will route you to the right ThelmaSays team: events, cleaning, hiring, coaching or HerHaven.",
  path: "/contact",
});

const routes = [
  { need: "Book Thelma to speak or host", href: "/work-with-thelma#speaking", live: true },
  { need: "Get a space cleaned", href: "/services/crystal-clean/request", live: true },
  { need: "Book a coaching session", href: "/work-with-thelma#coaching", live: true },
  { need: "Produce an event or content", href: "/work-with-thelma#productions", live: true },
  { need: "Hire staff for my business", href: "/services", live: false },
  { need: "Join HerHaven", href: "/herhaven", live: false },
];

export default function ContactPage() {
  return (
    <>
      <PageHero index="00" label="Get in touch" title={["What do you need ", { em: "help with?" }]} intro="Choose one. We will take you to the right form, so your request reaches the right person first time." />
      <section aria-label="Choose what you need" className="pb-[var(--section-y-lg)]">
        <ul className="container-x grid gap-3 md:grid-cols-2">
          {routes.map((r, i) => (
            <li key={r.need} data-reveal style={{ ["--i" as string]: i }}>
              <Link href={r.href} className="group flex min-h-20 items-center justify-between gap-6 rounded-card border border-grey-200 px-6 py-5 transition-[background-color,border-color] duration-[200ms] hover:border-burgundy-700 hover:bg-pink-50">
                <span className="font-display text-h3">{r.need}</span>
                <span aria-hidden="true" className="text-burgundy-700 transition-transform duration-[200ms] group-hover:translate-x-1">→</span>
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
