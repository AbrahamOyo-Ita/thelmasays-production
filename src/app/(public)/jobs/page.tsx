import Link from "@/components/ui/link";
import { JsonLd } from "@/components/public/json-ld";
import { SplitWords } from "@/components/motion/split-words";
import { DemoLabel, SectionLabel, Tag } from "@/components/ui/labels";
import { ButtonLink } from "@/components/ui/button";
import { EMPLOYMENT_TYPE, WORK_MODE } from "@/domain/rec/labels";
import { loadVacancies, salaryText } from "@/domain/rec/public";
import { ld, pageMetadata } from "@/lib/seo";
import { formatDate } from "@/lib/time";

export const metadata = pageMetadata({
  title: "Jobs",
  description: "Open roles placed by the ThelmaSays Recruitment Academy. Apply from your phone, follow every step, and keep your details private.",
  path: "/jobs",
});
export const revalidate = 300;

/** REC-201, REC-202: live vacancies. Employer contact details never appear. */
export default async function JobsPage() {
  const { vacancies, demo, unavailable } = await loadVacancies();
  return (
    <>
      <JsonLd data={ld.breadcrumbs([{ name: "Home", path: "/" }, { name: "Jobs", path: "/jobs" }])} />
      <section className="pt-10 pb-12 md:pt-20 md:pb-16">
        <div className="container-x">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <SectionLabel index="06">Recruitment Academy</SectionLabel>
            {demo && <DemoLabel />}
          </div>
          <SplitWords as="h1" mode="intro" className="mt-8 max-w-[16ch] text-display text-grey-950" parts={["Your next role, ", { em: "fairly found." }]} />
          <p className="intro-rise mt-8 max-w-[38rem] text-lead text-grey-700">Vacancies from employers we have checked. Apply once from your phone, then follow every step from your account.</p>
        </div>
      </section>
      <section aria-label="Open roles" className="container-x pb-[var(--section-y)]">
        {unavailable ? (
          <p role="status" className="rounded-media bg-porcelain p-8 text-grey-700">Jobs cannot load right now. Try again in a minute.</p>
        ) : vacancies.length === 0 ? (
          <div className="rounded-media bg-porcelain p-10">
            <p className="text-h3 text-grey-950">No open roles right now.</p>
            <p className="mt-3 text-grey-700">New roles appear here first. Check back soon.</p>
          </div>
        ) : (
          <ul className="divide-y divide-grey-200 border-y border-grey-200">
            {vacancies.map((v) => (
              <li key={v.slug}>
                <Link href={`/jobs/${v.slug}`} className="group grid gap-3 py-8 md:grid-cols-[minmax(0,1fr)_auto] md:items-center md:gap-8">
                  <div className="min-w-0">
                    <h2 className="text-h3 text-grey-950 transition-colors group-hover:text-burgundy-700">{v.title}</h2>
                    <p className="mt-2 max-w-[44rem] text-grey-700">{v.summary}</p>
                    <div className="mt-4 flex flex-wrap items-center gap-2 text-small text-grey-500">
                      <Tag>{WORK_MODE[v.workMode]}</Tag>
                      <span>{v.location}</span><span aria-hidden="true">·</span><span>{EMPLOYMENT_TYPE[v.employmentType] ?? v.employmentType}</span>
                      {v.employer && <><span aria-hidden="true">·</span><span>{v.employer}</span></>}
                      {salaryText(v) && <><span aria-hidden="true">·</span><span className="tabular font-semibold text-grey-950">{salaryText(v)}</span></>}
                    </div>
                  </div>
                  <p className="text-small text-grey-500">{v.closesAt ? `Closes ${formatDate(v.closesAt)}` : `Posted ${formatDate(v.publishedAt)}`} <span aria-hidden="true" className="ml-2 text-burgundy-700">→</span></p>
                </Link>
              </li>
            ))}
          </ul>
        )}
        <div className="mt-20 grid gap-6 rounded-media bg-burgundy-900 p-8 text-white md:grid-cols-[minmax(0,1fr)_auto] md:items-center md:p-12">
          <div>
            <h2 className="text-h2">Hiring? <em className="serif-em text-pink-300">We find the people.</em></h2>
            <p className="mt-3 max-w-[36rem] text-pink-100">Tell us about your organisation. Once we have checked it, we shortlist candidates for your roles and share them with you privately.</p>
          </div>
          <ButtonLink href="/jobs/employers" variant="inverse" size="lg" arrow>Register as an employer</ButtonLink>
        </div>
      </section>
    </>
  );
}
