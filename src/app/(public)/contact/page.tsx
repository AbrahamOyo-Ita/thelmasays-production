import Link from "@/components/ui/link";
import { PageHero } from "@/components/public/page-hero";
import { ContactComposer } from "@/components/public/contact-composer";
import { pageMetadata } from "@/lib/seo";
import { displayPhone, site, whatsappLink } from "@/lib/site";

export const metadata = pageMetadata({
  title: "Get in touch",
  description: "Message the ThelmaSays team about events, cleaning, hiring, coaching or HerHaven. A person replies in a chat on this site.",
  path: "/contact",
});

const routes = [
  { need: "Book Thelma to speak or host", href: "/work-with-thelma#speaking" },
  { need: "Get a space cleaned", href: "/services/crystal-clean/request" },
  { need: "Book a coaching session", href: "/services/coaching" },
  { need: "Produce an event or content", href: "/work-with-thelma/productions" },
  { need: "Hire staff for my business", href: "/jobs/employers" },
  { need: "Join HerHaven", href: "/herhaven" },
];

export default function ContactPage() {
  return (
    <>
      <PageHero index="00" label="Get in touch" title={["What do you need ", { em: "help with?" }]} intro="Tell us here and a person replies in a private chat on this site. You can send photos, documents and voice notes too." />
      <section aria-label="Contact the team" className="pb-[var(--section-y-lg)]">
        <div className="container-x grid grid-cols-1 gap-10 lg:grid-cols-12 lg:gap-12">
          <div className="min-w-0 lg:col-span-7">
            <ContactComposer />
          </div>
          <aside className="flex min-w-0 flex-col gap-10 lg:col-span-5" aria-label="Other ways in">
            <div>
              <h2 className="text-[1.25rem] font-semibold tracking-[-0.02em]">Already know what you need?</h2>
              <p className="mt-2 text-grey-700">These forms ask the right questions up front, so you get a quote or a booking faster.</p>
              <ul className="mt-5 flex flex-col gap-2">
                {routes.map((r) => (
                  <li key={r.href}>
                    <Link href={r.href} className="group flex min-h-14 items-center justify-between gap-4 rounded-pill border border-grey-200 py-2 pr-2 pl-5 font-semibold transition-[background-color,border-color] duration-[200ms] hover:border-burgundy-700 hover:bg-pink-50">
                      <span>{r.need}</span>
                      <span aria-hidden="true" className="grid size-9 shrink-0 place-items-center rounded-full bg-pink-100 text-burgundy-700">
                        <svg width="14" height="14" viewBox="0 0 16 16" className="-rotate-45 transition-transform duration-[200ms] group-hover:rotate-0"><path d="M3 8h10M9 4l4 4-4 4" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" /></svg>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
            <div className="rounded-panel bg-pink-50 p-6">
              <h2 className="text-[1.125rem] font-semibold tracking-[-0.01em]">Other ways to reach us</h2>
              <dl className="mt-4 grid gap-3 text-small">
                <div>
                  <dt className="text-grey-500">Email</dt>
                  <dd><a href={`mailto:${site.email}`} className="font-semibold break-all text-burgundy-700 hover:text-burgundy-900">{site.email}</a></dd>
                </div>
                <div>
                  <dt className="text-grey-500">WhatsApp</dt>
                  <dd><a href={whatsappLink("Hello ThelmaSays.")} target="_blank" rel="noopener noreferrer" className="font-semibold text-burgundy-700 hover:text-burgundy-900">{displayPhone(site.whatsapp)}</a></dd>
                </div>
                <div>
                  <dt className="text-grey-500">Based in</dt>
                  <dd className="font-semibold">{site.city}, {site.region}, Nigeria</dd>
                </div>
              </dl>
            </div>
          </aside>
        </div>
      </section>
    </>
  );
}
