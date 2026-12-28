import Link from "next/link";
import { PageHero } from "@/components/public/page-hero";
import { AbstractArt } from "@/components/public/art";
import { JsonLd } from "@/components/public/json-ld";
import { ld, pageMetadata } from "@/lib/seo";

export const metadata = pageMetadata({
  title: "Services",
  description: "Crystal Clean cleaning in Calabar, recruitment for employers and practical training cohorts, all run to Thelma Benson's standard.",
  path: "/services",
});

const services = [
  { name: "Crystal Clean", line: "Residential, deep, office and post-construction cleaning in Calabar.", href: "/services/crystal-clean", cta: "Request cleaning", tint: "pink" as const, live: true },
  { name: "Coaching", line: "See available sessions and choose a time with Thelma.", href: "/services/coaching", cta: "View sessions", tint: "porcelain" as const, live: true },
  { name: "Recruitment for employers", line: "Vetted candidates, shared privately, for roles you need filled.", href: "/contact?need=hire", cta: "Hire talent", tint: "burgundy" as const, live: false },
  { name: "Training", line: "Cohort-based programmes with attendance and verifiable certificates.", href: "/services/training", cta: "See cohorts", tint: "porcelain" as const, live: true },
];

export default function ServicesPage() {
  return (
    <>
      <JsonLd data={ld.breadcrumbs([{ name: "Home", path: "/" }, { name: "Services", path: "/services" }])} />
      <PageHero index="01" label="Services" title={["Done ", { em: "properly." }, " Every time."]} intro="Services for homes, offices and employers. Each one starts with a short request and a clear quote."
        cues={services.map((s) => ({ title: s.name, line: s.line }))} cuesTitle="What we offer" />
      <section aria-label="Service list" className="pb-[var(--section-y-lg)]">
        <ul className="container-x grid gap-6 md:grid-cols-2 lg:grid-cols-4">
          {services.map((s, i) => (
            <li key={s.name} data-reveal style={{ ["--i" as string]: i }}>
              <Link href={s.href} className="group flex h-full flex-col">
                <div className="aspect-[4/5] overflow-hidden rounded-media">
                  <AbstractArt tint={s.tint} variant={(["arch", "orb", "bands"] as const)[i] ?? "arch"} className="transition-transform duration-[800ms] ease-out group-hover:scale-[1.04]" />
                </div>
                <h2 className="mt-6 text-h3">{s.name}</h2>
                <p className="mt-2 text-grey-700">{s.line}</p>
                <span className="mt-5 inline-flex items-center gap-2 self-start border-b border-burgundy-700 pb-1 font-semibold text-burgundy-700">
                  {s.cta} <span aria-hidden="true">→</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
