import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { DemoLabel, StatusBadge } from "@/components/ui/labels";
import { Wordmark } from "@/components/public/wordmark";

export const metadata: Metadata = { title: "Request status", robots: { index: false, follow: false } };

/**
 * FND-ID-02 / SEC-06 placeholder. A reference alone never opens a record: a token is required.
 * Sprint 0 accepts only the literal demo token and shows demo state. Week 1 replaces this with an HMAC-verified RPC.
 */
export default async function StatusPage({ params, searchParams }: { params: Promise<{ reference: string }>; searchParams: Promise<{ t?: string }> }) {
  const { reference } = await params;
  const { t } = await searchParams;
  if (!/^CC-[2-9A-HJKMNP-TV-Z]{5}$/.test(reference) || t !== "demo") notFound();
  const steps = ["Submitted", "Quoted", "Awaiting payment", "Confirmed", "Assigned", "Completed"];
  return (
    <main className="min-h-svh bg-porcelain py-10">
      <div className="mx-auto max-w-xl px-5">
        <Link href="/" aria-label="ThelmaSays home">
          <Wordmark />
        </Link>
        <div className="mt-10 rounded-media bg-white p-7 md:p-10">
          <div className="flex items-center justify-between gap-4">
            <p className="eyebrow text-grey-500">Crystal Clean request</p>
            <DemoLabel />
          </div>
          <h1 className="tabular mt-4 font-display text-h1 text-burgundy-700">{reference}</h1>
          <div className="mt-5 flex flex-wrap gap-2">
            <StatusBadge status="info">Submitted</StatusBadge>
            <StatusBadge status="neutral">Unpaid</StatusBadge>
          </div>
          <ol className="mt-8 space-y-0">
            {steps.map((s, i) => (
              <li key={s} className="flex items-center gap-4 border-t hairline py-3.5">
                <span aria-hidden="true" className={i === 0 ? "size-2.5 rounded-full bg-burgundy-700" : "size-2.5 rounded-full border border-grey-300"} />
                <span className={i === 0 ? "font-semibold text-grey-950" : "text-grey-500"}>{s}</span>
                {i === 0 && <span className="ml-auto text-small text-grey-500">Now</span>}
              </li>
            ))}
          </ol>
          <p className="mt-6 rounded-card bg-pink-50 p-4 text-small text-grey-950">
            Next: a manager reviews your request and sends a quote, usually within one working day. You can accept it right here.
          </p>
        </div>
      </div>
    </main>
  );
}
