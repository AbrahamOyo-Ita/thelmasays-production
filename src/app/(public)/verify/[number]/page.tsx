import type { Metadata } from "next";
import Link from "next/link";
import { PrintButton } from "@/components/public/verify/print-button";
import { Wordmark } from "@/components/public/wordmark";
import { DemoLabel, StatusBadge } from "@/components/ui/labels";
import { DEMO_CERTIFICATE } from "@/content/demo-training";
import { CERT_NUMBER, verifyCertificate, type VerifiedCertificate } from "@/domain/ops/training-completion";
import { databaseConfigured } from "@/lib/db/server";
import { demoAllowed } from "@/lib/demo";
import { formatDate } from "@/lib/time";

// Certificates carry a person's name: never indexed, never in the sitemap.
export const metadata: Metadata = { title: "Certificate", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

function demoCertificate(): VerifiedCertificate {
  return {
    number: DEMO_CERTIFICATE, holderName: "Demo Participant", programme: "Demo programme title", cohort: "Demo cohort", unit: "Training",
    completedOn: "2027-02-20", issuedAt: "2027-02-21T10:00:00Z", status: "valid",
  };
}

const day = (iso: string) => formatDate(new Date(`${iso.slice(0, 10)}T12:00:00Z`));

export default async function CertificatePage({ params }: { params: Promise<{ number: string }> }) {
  const number = decodeURIComponent((await params).number).trim().toUpperCase();
  let cert: VerifiedCertificate | null = null;
  let demo = false;
  if (databaseConfigured()) cert = CERT_NUMBER.test(number) ? await verifyCertificate(number).catch(() => null) : null;
  else if (demoAllowed() && number === DEMO_CERTIFICATE) {
    cert = demoCertificate();
    demo = true;
  }

  if (!cert) {
    return (
      <section aria-labelledby="nf-title" className="container-x flex min-h-[70svh] flex-col justify-center pt-32 pb-[var(--section-y)]">
        <div className="mx-auto w-full max-w-xl text-center">
          <StatusBadge status="danger">Not found</StatusBadge>
          <h1 id="nf-title" className="mt-4 font-display text-[2.5rem] leading-tight">We could not find that certificate</h1>
          <p className="mt-3 text-grey-700">
            Check the number <span className="tabular font-semibold">{number.slice(0, 20)}</span> against the certificate. Numbers look like TC-7K3Q9-M2XW8.
          </p>
          <Link href="/verify" className="mt-6 inline-flex min-h-11 items-center font-semibold text-burgundy-700 underline underline-offset-4">Try another number</Link>
        </div>
      </section>
    );
  }

  const valid = cert.status === "valid";
  return (
    <section aria-labelledby="cert-title" className="container-x pt-28 pb-[var(--section-y)] print:p-0">
      <div className="mx-auto flex max-w-4xl flex-col gap-5">
        <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
          <div className="flex items-center gap-3">
            <StatusBadge status={valid ? "success" : "danger"}>{valid ? "Genuine and valid" : "Revoked"}</StatusBadge>
            {demo && <DemoLabel />}
          </div>
          {valid && <PrintButton />}
        </div>
        {!valid && (
          <p role="status" className="rounded-card bg-danger-50 p-4 text-small text-danger-700">
            This certificate was issued by ThelmaSays but has since been revoked. It is no longer valid.
          </p>
        )}

        <article className="relative overflow-hidden rounded-media bg-porcelain p-3 shadow-panel print:rounded-none print:shadow-none">
          <div className="relative rounded-[1.125rem] border border-burgundy-700/25 bg-white px-6 py-12 text-center sm:px-14 sm:py-16">
            <div aria-hidden="true" className="pointer-events-none absolute -top-24 -left-24 size-72 rounded-full bg-pink-50" />
            <div aria-hidden="true" className="pointer-events-none absolute -right-20 -bottom-28 size-72 rounded-full bg-pink-50" />
            <div className="relative">
              <Wordmark className="text-[1.75rem]" />
              <p className="eyebrow mt-8 text-grey-500">Certificate of completion</p>
              <p className="mt-6 text-grey-700">This certifies that</p>
              <h1 id="cert-title" className="mt-3 font-display text-[2.5rem] leading-[1.05] tracking-[-0.02em] text-burgundy-900 sm:text-[4rem]">
                <em className="serif-em">{cert.holderName}</em>
              </h1>
              <p className="mx-auto mt-5 max-w-lg text-grey-700">has completed</p>
              <p className="mt-2 font-display text-[1.5rem] leading-tight sm:text-[2rem]">{cert.programme}</p>
              <p className="mt-2 text-small text-grey-500">{cert.unit} · {cert.cohort} · completed {day(cert.completedOn)}</p>
              <div aria-hidden="true" className="mx-auto mt-10 h-px w-24 bg-burgundy-700/30" />
              <dl className="mt-6 flex flex-wrap justify-center gap-x-10 gap-y-3 text-small">
                <div><dt className="text-grey-500">Certificate number</dt><dd className="tabular font-semibold">{cert.number}</dd></div>
                <div><dt className="text-grey-500">Issued</dt><dd className="font-semibold">{day(cert.issuedAt)}</dd></div>
                <div><dt className="text-grey-500">Verify at</dt><dd className="font-semibold">thelmasays.com/verify</dd></div>
              </dl>
            </div>
          </div>
        </article>
        <p className="text-center text-micro text-grey-500 print:hidden">
          This page is the record. If the details here differ from a printed copy, trust this page.
        </p>
      </div>
    </section>
  );
}
