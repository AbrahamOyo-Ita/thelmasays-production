import Link from "next/link";
import { primaryNav } from "@/lib/site";
import type { SiteSettings } from "@/domain/cms/pages";
import { SignOff } from "./sign-off";
import { Wordmark } from "./wordmark";

export function Footer({ settings }: { settings: SiteSettings }) {
  const year = new Date().getFullYear();
  return (
    <footer className="on-dark relative overflow-hidden bg-burgundy-900 text-pink-100">
      <div className="container-x section-y">
        <SignOff text={settings.signoff} cta={settings.signoffCta} />
        <div className="mt-20 grid gap-12 border-t border-white/10 pt-12 md:grid-cols-12">
          <div className="md:col-span-4">
            <Wordmark tone="light" className="text-[2rem]" />
            <p className="mt-4 max-w-xs text-small text-pink-100">{settings.footerLine}</p>
            {settings.social.length > 0 && (
              <ul className="mt-6 flex flex-wrap gap-x-5 gap-y-2 text-small">
                {settings.social.map((s, i) => (
                  <li key={`${i}-${s.link.href}`}>
                    <a href={s.link.href} rel="noopener noreferrer me" target="_blank" className="inline-block py-1.5 text-white underline decoration-pink-300/50 underline-offset-4 hover:text-pink-300">
                      {s.link.label}
                      <span className="sr-only"> (opens in a new tab)</span>
                    </a>
                  </li>
                ))}
              </ul>
            )}
          </div>
          <nav aria-label="Footer" className="md:col-span-3">
            <h2 className="eyebrow mb-4 font-sans text-pink-300">Explore</h2>
            <ul className="space-y-1">
              {primaryNav.map((n) => (
                <li key={n.href}>
                  <Link className="inline-block py-1.5 text-white transition-colors hover:text-pink-300" href={n.href}>
                    {n.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
          <div className="md:col-span-3">
            <h2 className="eyebrow mb-4 font-sans text-pink-300">Contacts by business</h2>
            <ul className="space-y-2 text-small">
              {settings.contacts.map((c, i) => (
                <li key={`${i}-${c.name}`} className="flex justify-between gap-4">
                  <span className="text-white">{c.name}</span>
                  <span className="text-right text-pink-100">{c.value}</span>
                </li>
              ))}
            </ul>
          </div>
          <div className="md:col-span-2">
            <h2 className="eyebrow mb-4 font-sans text-pink-300">Policies</h2>
            <ul className="space-y-2 text-small text-pink-100">
              <li>Privacy</li>
              <li>Terms</li>
              <li>Booking and refunds</li>
              <li className="text-pink-300">In legal review</li>
            </ul>
          </div>
        </div>
        <div className="mt-16 flex flex-col justify-between gap-3 text-micro text-pink-100 md:flex-row">
          <p>© {year} ThelmaSays. All rights reserved.</p>
          <p>{settings.place}</p>
        </div>
      </div>
    </footer>
  );
}
