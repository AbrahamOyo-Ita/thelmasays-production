import { PageHero } from "@/components/public/page-hero";
import { JsonLd } from "@/components/public/json-ld";
import { getPaymentProvider } from "@/domain/fin/providers";
import { RegisterDialog } from "@/components/public/training/register-dialog";
import { DemoLabel } from "@/components/ui/labels";
import { demoCohorts } from "@/content/demo-training";
import { feeLabel, formatDay, listPublicCohorts, type PublicCohort } from "@/domain/ops/training";
import { databaseConfigured } from "@/lib/db/server";
import { demoAllowed } from "@/lib/demo";
import { ld, pageMetadata } from "@/lib/seo";

export const metadata = pageMetadata({
  title: "Training: upcoming cohorts",
  description: "Practical training cohorts from ThelmaSays. See dates and seats, register in a minute and pay by bank transfer.",
  path: "/services/training",
});
/** Served from cache and refreshed at most a minute later; checkout always re-checks stock on the server (D-067). */
export const revalidate = 60;

const steps = [
  { t: "Register", d: "Pick a cohort and add your name and email." },
  { t: "Pay", d: "Transfer from your bank app. Your seat is held for 30 minutes." },
  { t: "Upload", d: "Send your receipt. The seat stays yours while we check." },
  { t: "Confirmed", d: "We confirm by email and send joining details." },
];

function seatsText(c: PublicCohort) {
  if (c.seatsLeft === 0) return "Full: join the waitlist";
  return c.seatsLeft === 1 ? "1 seat left" : `${c.seatsLeft} seats left`;
}

export default async function TrainingPage() {
  let cohorts: PublicCohort[] = [];
  let demo = false;
  let unavailable = false;
  if (databaseConfigured()) cohorts = await listPublicCohorts().catch(() => ((unavailable = true), []));
  else if (demoAllowed()) {
    cohorts = demoCohorts;
    demo = true;
  }

  return (
    <>
      <JsonLd data={ld.breadcrumbs([{ name: "Home", path: "/" }, { name: "Services", path: "/services" }, { name: "Training", path: "/services/training" }])} />
      <PageHero index="03" label="Training" title={["Learn it ", { em: "properly." }]} intro="Cohorts with real dates, a fixed number of seats and a certificate you can verify."
        cuesTitle="Every cohort has"
        cues={[
          { title: "Real dates", line: "Start and end dates are fixed before you register." },
          { title: "A fixed number of seats", line: "When a cohort is full, you can join the waitlist." },
          { title: "A certificate you can verify", line: "Employers check it by number at /verify." },
        ]}
      />

      <section aria-labelledby="cohorts-title" className="container-x pb-[var(--section-y)]">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="cohorts-title" className="text-h3">Upcoming cohorts</h2>
          {demo && <DemoLabel />}
        </div>
        {cohorts.length === 0 ? (
          <p className="mt-6 rounded-media bg-porcelain p-8 text-grey-700">
            {unavailable ? "We could not load cohorts just now. Refresh in a minute." : "No cohorts are open right now. Message us on WhatsApp to hear about the next one."}
          </p>
        ) : (
          <ul className="mt-8 grid gap-6 lg:grid-cols-2">
            {cohorts.map((c) => (
              <li key={c.cohortId} className="flex flex-col rounded-media bg-porcelain p-7 md:p-9">
                <p className="eyebrow text-grey-500">{c.cohortName}</p>
                <h3 className="mt-3 font-display text-[1.75rem] leading-tight">{c.programmeTitle}</h3>
                {c.programmeSummary && <p className="mt-3 text-grey-700">{c.programmeSummary}</p>}
                <dl className="mt-6 grid grid-cols-2 gap-4 border-t hairline pt-6 text-small">
                  <div>
                    <dt className="text-grey-500">Dates</dt>
                    <dd className="mt-1 font-semibold">{c.startsOn === c.endsOn ? formatDay(c.startsOn) : `${formatDay(c.startsOn)} to ${formatDay(c.endsOn)}`}</dd>
                  </div>
                  <div>
                    <dt className="text-grey-500">Fee</dt>
                    <dd className="tabular mt-1 font-semibold">{feeLabel(c.feeKobo)}</dd>
                  </div>
                  {c.schedule && (
                    <div>
                      <dt className="text-grey-500">When</dt>
                      <dd className="mt-1 font-semibold">{c.schedule}</dd>
                    </div>
                  )}
                  {c.location && (
                    <div>
                      <dt className="text-grey-500">Where</dt>
                      <dd className="mt-1 font-semibold">{c.location}</dd>
                    </div>
                  )}
                </dl>
                <div className="mt-auto flex flex-wrap items-center justify-between gap-4 pt-7">
                  <p className={c.seatsLeft === 0 ? "text-small font-semibold text-burgundy-700" : "text-small font-semibold text-grey-950"}>{seatsText(c)}</p>
                  <RegisterDialog cohortId={c.cohortId} title={c.programmeTitle} feeKobo={c.feeKobo} full={c.seatsLeft === 0} online={getPaymentProvider() !== null} />
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="how-title" className="container-x pb-[var(--section-y-lg)]">
        <h2 id="how-title" className="text-h3">How registration works</h2>
        <ol className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {steps.map((s, i) => (
            <li key={s.t} className="rounded-media bg-white p-6 ring-1 ring-grey-200">
              <p className="tabular text-small font-semibold text-burgundy-700">0{i + 1}</p>
              <p className="mt-3 font-semibold">{s.t}</p>
              <p className="mt-1 text-small text-grey-700">{s.d}</p>
            </li>
          ))}
        </ol>
      </section>
    </>
  );
}
