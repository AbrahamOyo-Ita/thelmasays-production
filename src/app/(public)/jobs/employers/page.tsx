import { EmployerForm } from "@/components/public/jobs/forms";
import { PageHero } from "@/components/public/page-hero";
import { pageMetadata } from "@/lib/seo";

export const metadata = pageMetadata({
  title: "Hire through the Recruitment Academy",
  description: "Register your organisation with the ThelmaSays Recruitment Academy. We check every employer, then shortlist candidates for your roles.",
  path: "/jobs/employers",
});

/** REC-001 */
export default function EmployersPage() {
  return (
    <PageHero index="06" label="For employers" title={["Hire the right person, ", { em: "first time." }]}
      intro="Tell us about your organisation. We check every employer before their roles go live, then shortlist and share candidates with you privately.">
      <div className="mt-12 grid gap-12 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        <ol className="flex flex-col gap-6 text-grey-700">
          {[
            ["Register", "Your organisation and a contact. A CAC number speeds up checks."],
            ["We verify", "Usually within 2 working days. Then we agree the role and the fee with you."],
            ["Meet candidates", "Shortlisted people are shared with you for 30 days, in your account."],
          ].map(([t, d], i) => (
            <li key={t} className="flex gap-4">
              <span className="tabular font-display text-[1.5rem] text-burgundy-700">{i + 1}</span>
              <span><span className="block font-semibold text-grey-950">{t}</span>{d}</span>
            </li>
          ))}
        </ol>
        <div className="rounded-media bg-white p-6 ring-1 ring-grey-200 md:p-8"><EmployerForm /></div>
      </div>
    </PageHero>
  );
}
