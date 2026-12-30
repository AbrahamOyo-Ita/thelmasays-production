import Link from "@/components/ui/link";
import { primaryNav, site } from "@/lib/site";
import { businesses } from "@/content/demo";
import { ButtonLink } from "@/components/ui/button";
import { SubscribeForm } from "./subscribe-form";
import { Wordmark } from "./wordmark";

const policies = [
  ["privacy", "Privacy"],
  ["terms", "Terms"],
  ["booking-and-refunds", "Booking and refunds"],
] as const;

/**
 * D-068 footer, after the owner's reference: a gradient call-to-action card, then a light block with the brand,
 * two link columns and the newsletter, then a rounded strip with the small print.
 */
export function Footer() {
  const year = new Date().getFullYear();
  return (
    <footer className="bg-porcelain pt-[var(--section-y)] pb-5 print:hidden">
      <div className="container-x">
        <div className="footer-cta on-dark relative overflow-hidden rounded-[2rem] px-6 py-16 text-center text-white md:px-12 md:py-24">
          <span aria-hidden="true" className="footer-cta-swoosh" />
          <h2 className="relative mx-auto max-w-[16ch] text-[clamp(2rem,1.3rem+2.8vw,3.75rem)] leading-[1.05] font-medium tracking-[-0.035em] text-balance">
            Let&apos;s build something <em className="serif-em text-pink-100">together.</em>
          </h2>
          <p className="relative mx-auto mt-5 max-w-[34rem] text-pretty text-pink-100">
            A speaker for your stage, a team for your space, the right hire or a seat at HerHaven. Tell us what you need and we will take it from there.
          </p>
          <ButtonLink href="/contact" variant="inverse" size="lg" arrow className="relative mt-9">
            Start a conversation
          </ButtonLink>
        </div>

        <div className="mt-16 grid grid-cols-2 gap-x-6 gap-y-12 md:grid-cols-12 md:gap-8">
          <div className="col-span-2 md:col-span-12 lg:col-span-4">
            <Link href="/" aria-label="ThelmaSays home" className="inline-block rounded-pill">
              <Wordmark />
            </Link>
            <p className="mt-4 max-w-xs text-small text-grey-700">
              One home for Thelma Benson&apos;s businesses, her stage and her community. Calabar, Nigeria.
            </p>
            <p className="mt-4 text-small text-grey-700">
              <Link href="/contact" className="footer-link inline">Message us on the site</Link>, or write to{" "}
              <a href={`mailto:${site.email}`} className="footer-link inline break-all">{site.email}</a>
            </p>
            {site.social.length > 0 && (
              <ul className="mt-6 flex gap-2" aria-label="Follow Thelma">
                {site.social.map((s) => (
                  <li key={s.href}>
                    <a href={s.href} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center rounded-pill bg-white px-4 text-small font-medium text-grey-700 ring-1 ring-grey-200 transition-colors hover:text-burgundy-700">
                      {s.label}
                    </a>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <nav aria-label="Footer" className="min-w-0 md:col-span-3 lg:col-span-2">
            <h2 className="text-[1.125rem] font-semibold tracking-[-0.01em] text-grey-950">Explore</h2>
            <ul className="mt-4">
              {primaryNav.map((n) => (
                <li key={n.href}>
                  <Link className="footer-link" href={n.href}>
                    {n.label}
                  </Link>
                </li>
              ))}
              <li>
                <Link className="footer-link" href="/account">
                  Your account
                </Link>
              </li>
            </ul>
          </nav>

          <div className="min-w-0 md:col-span-4 lg:col-span-2">
            <h2 className="text-[1.125rem] font-semibold tracking-[-0.01em] text-grey-950">Businesses</h2>
            <ul className="mt-4">
              {businesses.map((b) => (
                <li key={b.slug}>
                  <Link href={b.cta.href} className="footer-link">
                    {b.name}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          <div className="col-span-2 min-w-0 md:col-span-5 lg:col-span-4">
            <h2 className="text-[1.125rem] font-semibold tracking-[-0.01em] text-grey-950">Letters from Thelma</h2>
            <p className="mt-4 mb-5 max-w-sm text-small text-grey-700">One useful email a month on business, hosting and building something of your own.</p>
            <SubscribeForm variant="inline" />
          </div>
        </div>

        <div className="mt-14 flex flex-col gap-1 rounded-[1.25rem] bg-white px-6 py-3 text-small text-grey-500 ring-1 ring-grey-200 md:flex-row md:items-center md:justify-between">
          <p className="py-2">© {year} ThelmaSays. All rights reserved.</p>
          <ul className="flex flex-wrap gap-x-6" aria-label="Policies">
            {policies.map(([slug, label]) => (
              <li key={slug}>
                <Link href={`/policies/${slug}`} className="inline-flex min-h-11 items-center transition-colors hover:text-burgundy-700">
                  {label}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </footer>
  );
}
