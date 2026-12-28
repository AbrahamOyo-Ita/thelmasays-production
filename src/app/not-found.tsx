import type { Metadata } from "next";
import Link from "@/components/ui/link";
import { Footer } from "@/components/public/footer";
import { Header } from "@/components/public/header";
import { ButtonLink } from "@/components/ui/button";

export const metadata: Metadata = { title: "Page not found", robots: { index: false } };

/** Any unknown address. Same frame as the public site, with the next useful step. */
export default function NotFound() {
  return (
    <>
      <Header />
      <main id="main" tabIndex={-1} className="outline-none">
        <section className="container-x pt-16 pb-[var(--section-y)] md:pt-28">
          <p className="eyebrow text-grey-500">404</p>
          <h1 className="mt-6 max-w-[16ch] text-display text-grey-950">This page is <em className="serif-em">not here.</em></h1>
          <p className="mt-8 max-w-[36rem] text-lead text-grey-700">The link may be old or mistyped. Start from one of these instead.</p>
          <div className="mt-10 flex flex-wrap items-center gap-4">
            <ButtonLink href="/" size="lg" arrow>Go to the home page</ButtonLink>
            <Link href="/work-with-thelma" className="link-soft">Work with Thelma</Link>
            <Link href="/contact" className="link-soft">Contact us</Link>
          </div>
        </section>
      </main>
      <Footer />
    </>
  );
}
