import type { Metadata } from "next";
import Link from "@/components/ui/link";
import { notFound } from "next/navigation";
import { cache } from "react";
import { ArticleBody } from "@/components/public/articles";
import { ApplyForm } from "@/components/public/jobs/forms";
import { TrackEvent } from "@/components/analytics";
import { JsonLd } from "@/components/public/json-ld";
import { DemoLabel } from "@/components/ui/labels";
import { EMPLOYMENT_TYPE, JOB_POSTING_TYPE, WORK_MODE } from "@/domain/rec/labels";
import { loadVacancy, salaryText } from "@/domain/rec/public";
import { clip, plainText } from "@/lib/article-body";
import { site } from "@/lib/site";
import { ld, pageMetadata } from "@/lib/seo";
import { formatDate } from "@/lib/time";

/** Served from cache, refreshed every 5 minutes like the jobs list (D-067). */
export const revalidate = 300;
/** No roles are built ahead: each one is rendered on its first visit, then cached. */
export async function generateStaticParams() {
  return [];
}
const load = cache((slug: string) => loadVacancy(slug));

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const r = await load((await params).slug).catch(() => null);
  if (!r) return { title: "Job not found", robots: { index: false } };
  return pageMetadata({ title: `${r.vacancy.title}, ${r.vacancy.location}`, description: clip(r.vacancy.summary || r.vacancy.title), path: `/jobs/${r.vacancy.slug}`, noindex: r.demo || !r.vacancy.open });
}

/** REC-202: JobPosting structured data; no employer contact details. */
export default async function JobPage({ params }: { params: Promise<{ slug: string }> }) {
  const r = await load((await params).slug);
  if (!r) notFound();
  const { vacancy: v, demo } = r;
  const salary = salaryText(v);
  const posting = {
    "@context": "https://schema.org", "@type": "JobPosting", title: v.title, description: plainText(v.description) || v.summary,
    datePosted: v.publishedAt.toISOString(), ...(v.closesAt ? { validThrough: v.closesAt.toISOString() } : {}),
    employmentType: JOB_POSTING_TYPE[v.employmentType] ?? "OTHER",
    hiringOrganization: { "@type": "Organization", name: v.employer ?? `${site.name} Recruitment Academy`, sameAs: site.url },
    ...(v.workMode === "remote"
      ? { jobLocationType: "TELECOMMUTE", applicantLocationRequirements: { "@type": "Country", name: "Nigeria" } }
      : { jobLocation: { "@type": "Place", address: { "@type": "PostalAddress", addressLocality: v.location, addressCountry: "NG" } } }),
    ...(v.salaryMinKobo || v.salaryMaxKobo ? { baseSalary: { "@type": "MonetaryAmount", currency: v.currency, value: { "@type": "QuantitativeValue",
      ...(v.salaryMinKobo ? { minValue: Number(BigInt(v.salaryMinKobo) / 100n) } : {}), ...(v.salaryMaxKobo ? { maxValue: Number(BigInt(v.salaryMaxKobo) / 100n) } : {}),
      unitText: v.salaryPeriod === "year" ? "YEAR" : "MONTH" } } } : {}),
  };
  return (
    <>
      {!demo && v.open && <JsonLd data={[posting, ld.breadcrumbs([{ name: "Home", path: "/" }, { name: "Jobs", path: "/jobs" }, { name: v.title, path: `/jobs/${v.slug}` }])]} />}
      <TrackEvent event="job_viewed" props={{ vacancy_slug: v.slug }} />
      <section className="container-x pt-10 pb-[var(--section-y)] md:pt-20">
        <div className="mx-auto grid max-w-6xl gap-12 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
          <div>
            <div className="flex flex-wrap items-center gap-3">
              <Link href="/jobs" className="link-soft">All jobs</Link>
              {demo && <DemoLabel />}
            </div>
            <h1 className="mt-4 font-display text-[2.5rem] leading-[1.04] tracking-[-0.025em] md:text-[3.75rem]">{v.title}</h1>
            <dl className="mt-8 grid gap-5 border-y hairline py-6 sm:grid-cols-2">
              <div><dt className="text-small text-grey-500">Where</dt><dd className="mt-1 font-semibold">{v.location} · {WORK_MODE[v.workMode]}</dd></div>
              <div><dt className="text-small text-grey-500">Type</dt><dd className="mt-1 font-semibold">{EMPLOYMENT_TYPE[v.employmentType] ?? v.employmentType}</dd></div>
              {salary && <div><dt className="text-small text-grey-500">Pay</dt><dd className="tabular mt-1 font-semibold">{salary}</dd></div>}
              <div><dt className="text-small text-grey-500">Employer</dt><dd className="mt-1 font-semibold">{v.employer ?? "Shared when you are shortlisted"}</dd></div>
            </dl>
            <p className="mt-8 text-lead text-grey-700">{v.summary}</p>
            <ArticleBody body={v.description} className="mt-8" />
          </div>
          <div className="lg:sticky lg:top-28 lg:self-start">
            {v.open ? (
              <div className="rounded-media bg-white p-6 ring-1 ring-grey-200 md:p-8">
                <h2 className="font-display text-[1.75rem] leading-tight">Apply for this role</h2>
                <p className="mt-2 mb-6 text-small text-grey-500">{v.closesAt ? `Applications close ${formatDate(v.closesAt)}.` : "Takes about 3 minutes."}</p>
                <ApplyForm vacancyId={v.id} title={v.title} slug={v.slug} />
              </div>
            ) : (
              <p className="rounded-media bg-porcelain p-8 text-grey-700">This role is no longer taking applications. <Link href="/jobs" className="inline-link">See open roles</Link></p>
            )}
          </div>
        </div>
      </section>
    </>
  );
}
