import type { Metadata } from "next";
import Link from "@/components/ui/link";
import { DemoLabel } from "@/components/ui/labels";
import { emailSamples } from "@/domain/ntf/emails/samples";
import { site } from "@/lib/site";

export const metadata: Metadata = { title: "Email designs", robots: { index: false, follow: false } };

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");

/** D-077: every email the platform sends, rendered exactly as it goes out, with sample data. Nothing here is sent. */
export default function EmailDesignsPage() {
  const origin = process.env.NEXT_PUBLIC_SITE_URL || site.url;
  const samples = emailSamples(origin);
  const groups = [...new Set(samples.map((s) => s.group))];
  return (
    <main className="mx-auto max-w-7xl px-5 py-12 md:px-10">
      <Link href="/design" className="text-small text-grey-700 underline-offset-4 hover:underline">Design system</Link>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <h1 className="font-display text-h1">Email designs</h1>
        <DemoLabel />
      </div>
      <p className="mt-3 max-w-2xl text-lead text-grey-700">
        Every email customers, guests and the team receive, {samples.length} in all, shown as it is sent. Names, references and amounts are sample data.
      </p>
      <div className="mt-10 grid gap-10 lg:grid-cols-[220px_1fr]">
        <nav aria-label="Email groups" className="lg:sticky lg:top-8 lg:self-start">
          <ul className="flex flex-wrap gap-2 lg:flex-col lg:gap-1">
            {groups.map((g) => (
              <li key={g}>
                <a href={`#${slug(g)}`} className="inline-flex min-h-11 items-center rounded-full px-4 text-small font-semibold text-grey-700 hover:bg-grey-100 hover:text-grey-950 lg:w-full">
                  {g} <span className="ml-2 tabular text-grey-500">{samples.filter((s) => s.group === g).length}</span>
                </a>
              </li>
            ))}
          </ul>
        </nav>
        <div className="flex flex-col gap-16">
          {groups.map((g) => (
            <section key={g} id={slug(g)} aria-labelledby={`${slug(g)}-title`} className="scroll-mt-8">
              <h2 id={`${slug(g)}-title`} className="font-display text-h2">{g}</h2>
              <div className="mt-6 grid gap-8 2xl:grid-cols-2">
                {samples.filter((s) => s.group === g).map((s) => (
                  <article key={s.name} aria-label={s.name} className="flex flex-col overflow-hidden rounded-card border border-grey-200 bg-white">
                    <header className="border-b border-grey-200 px-5 py-4">
                      <h3 className="font-semibold text-grey-950">{s.name}</h3>
                      <p className="text-small text-grey-500">{s.when}</p>
                      <p className="mt-2 text-small text-grey-700"><span className="text-grey-500">Subject:</span> {s.mail.subject}</p>
                    </header>
                    <iframe title={`${s.name} email`} srcDoc={s.mail.html} sandbox="" loading="lazy" className="h-[720px] w-full bg-porcelain" />
                    <details className="border-t border-grey-200 px-5 py-3">
                      <summary className="min-h-11 cursor-pointer content-center text-small font-semibold text-grey-700">Plain text version</summary>
                      <pre className="mt-2 max-h-80 overflow-auto whitespace-pre-wrap rounded-input bg-grey-100 p-4 text-small text-grey-700">{s.mail.text}</pre>
                    </details>
                  </article>
                ))}
              </div>
            </section>
          ))}
        </div>
      </div>
    </main>
  );
}
