import Link from "next/link";
import { primaryNav } from "@/lib/site";
import { businesses } from "@/content/demo";
import { SignOff } from "./sign-off";
import { Wordmark } from "./wordmark";

export function Footer() {
  const year = new Date().getFullYear();
  return (
    <footer className="on-dark relative overflow-hidden bg-burgundy-900 text-pink-100 print:hidden">
      <div className="container-x section-y">
        <SignOff />
        <div className="mt-20 grid gap-12 border-t border-white/10 pt-12 md:grid-cols-12">
          <div className="md:col-span-12 lg:col-span-3">
            <Wordmark tone="light" className="text-[2rem]" />
            <p className="mt-4 max-w-xs text-small text-pink-100">One home for Thelma Benson&apos;s businesses, her stage and her community.</p>
          </div>
          <nav aria-label="Footer" className="md:col-span-4 lg:col-span-2">
            <h2 className="eyebrow mb-4 font-sans text-pink-300">Explore</h2>
            <ul>
              {primaryNav.map((n) => (
                <li key={n.href}>
                  <Link className="inline-flex min-h-11 items-center text-white transition-colors hover:text-pink-300" href={n.href}>
                    {n.label}
                  </Link>
                </li>
              ))}
              <li>
                <Link className="inline-flex min-h-11 items-center text-white transition-colors hover:text-pink-300" href="/account">
                  Your account
                </Link>
              </li>
            </ul>
          </nav>
          <div className="md:col-span-5">
            <h2 className="eyebrow mb-4 font-sans text-pink-300">By business</h2>
            <ul className="text-small">
              {businesses.map((b) => (
                <li key={b.slug}>
                  <Link href={b.cta.href} className="group flex min-h-11 items-center justify-between gap-4 border-b border-white/10 text-white transition-colors hover:text-pink-300">
                    <span>{b.name}</span>
                    <span className="text-pink-100 transition-transform group-hover:translate-x-1 group-hover:text-pink-300">
                      {b.cta.label} <span aria-hidden="true">→</span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
          <div className="md:col-span-3 lg:col-span-2">
            <h2 className="eyebrow mb-4 font-sans text-pink-300">Policies</h2>
            <ul className="text-small">
              {[["privacy", "Privacy"], ["terms", "Terms"], ["booking-and-refunds", "Booking and refunds"]].map(([slug, label]) => (
                <li key={slug}>
                  <Link href={`/policies/${slug}`} className="inline-flex min-h-11 items-center text-pink-100 underline-offset-4 hover:text-white hover:underline">{label}</Link>
                </li>
              ))}
            </ul>
          </div>
        </div>
        <div className="mt-16 flex flex-col justify-between gap-3 text-micro text-pink-100 md:flex-row">
          <p>© {year} ThelmaSays. All rights reserved.</p>
          <p>Calabar, Nigeria</p>
        </div>
      </div>
    </footer>
  );
}
