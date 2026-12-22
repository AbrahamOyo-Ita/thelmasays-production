import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";

export const metadata: Metadata = {
  title: "Verify a certificate",
  description: "Check that a ThelmaSays training certificate is genuine. Enter the number printed on it.",
  alternates: { canonical: "/verify" },
};

type Search = Record<string, string | string[] | undefined>;

/** TRN-006: anyone can check a certificate by its number. */
export default async function VerifyIndex({ searchParams }: { searchParams: Promise<Search> }) {
  const q = await searchParams;
  const raw = (Array.isArray(q.number) ? q.number[0] : q.number)?.trim().toUpperCase().replace(/\s+/g, "");
  if (raw) redirect(`/verify/${encodeURIComponent(raw)}`);
  return (
    <section aria-labelledby="verify-title" className="container-x flex min-h-[70svh] flex-col justify-center pt-32 pb-[var(--section-y)]">
      <div className="mx-auto w-full max-w-xl">
        <p className="eyebrow text-grey-500">Certificates</p>
        <h1 id="verify-title" className="mt-3 font-display text-[2.75rem] leading-[1.05] tracking-[-0.02em] md:text-[4rem]">
          Verify a <em className="serif-em text-burgundy-700">certificate.</em>
        </h1>
        <p className="mt-4 text-grey-700">Enter the number printed on the certificate, like TC-7K3Q9-M2XW8.</p>
        <form action="/verify" method="get" className="mt-8 flex flex-col gap-4 sm:flex-row sm:items-end">
          <div className="flex-1">
            <Field id="number" label="Certificate number">
              <Input id="number" name="number" required autoComplete="off" autoCapitalize="characters" spellCheck={false} maxLength={20} className="tabular uppercase" />
            </Field>
          </div>
          <Button type="submit" size="lg">Check certificate</Button>
        </form>
      </div>
    </section>
  );
}
