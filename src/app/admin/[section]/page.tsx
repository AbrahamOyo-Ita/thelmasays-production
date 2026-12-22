import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { buttonClass } from "@/components/ui/button";

const sections: Record<string, { title: string; when: string; body: string }> = {
  inbox: { title: "Inbox", when: "Week 2", body: "Every alert lands here with read and delivery state, filtered by business and priority." },
  calendar: { title: "Calendar", when: "Week 2", body: "Your one shared calendar: coaching, engagements, travel and blocked time." },
  finance: { title: "Finance", when: "Week 1 to 2", body: "Verified payments, invoices, refunds and the exception queue." },
  more: { title: "More", when: "Week 2", body: "Businesses, customers, content and settings, one tap away." },
  customers: { title: "Customers", when: "Week 1", body: "One record per person across every business." },
  operations: { title: "Operations", when: "Week 2", body: "Crystal Clean board, coaching, engagements and productions." },
  content: { title: "Content", when: "Week 2", body: "Pages, services, articles and media, with review before publish." },
  settings: { title: "Settings", when: "Week 1", body: "Staff, roles, notification preferences, devices and the audit log." },
};

export async function generateMetadata({ params }: { params: Promise<{ section: string }> }): Promise<Metadata> {
  const { section } = await params;
  return { title: sections[section]?.title ?? "Not found" };
}

export default async function SectionPage({ params }: { params: Promise<{ section: string }> }) {
  const { section } = await params;
  const s = sections[section];
  if (!s) notFound();
  return (
    <div className="mx-auto w-full max-w-[76rem] px-4 pt-[max(1.5rem,env(safe-area-inset-top))] pb-12 md:px-8 md:pt-10 lg:px-10">
      <header className="relative">
        <div aria-hidden="true" className="greeting-glow pointer-events-none absolute -top-24 -left-24 h-64 w-[32rem] max-w-[120vw]" />
        <h1 className="rise-in relative font-display text-[2.25rem] leading-[1.02] tracking-[-0.025em] md:text-[3.25rem]">{s.title}</h1>
        <p className="rise-in relative mt-3 max-w-[36rem] text-grey-700 md:text-[1.0625rem]" style={{ ["--i" as string]: 1 }}>
          {s.body}
        </p>
      </header>
      <div className="surface relative mt-10 flex flex-col items-center overflow-hidden px-6 py-14 text-center md:py-20">
        <span aria-hidden="true" className="relative mb-6 block h-24 w-[4.5rem] overflow-hidden rounded-t-full rounded-b-[10px] bg-pink-50 shadow-[inset_0_0_0_1px_var(--color-pink-100)]">
          <span className="absolute inset-x-3 bottom-3 top-6 rounded-t-full bg-pink-100" />
        </span>
        <p className="font-display text-[1.5rem] leading-tight">Arrives in {s.when}</p>
        <p className="mt-2 max-w-[28rem] text-small text-grey-700">This room is being prepared. Everything here will work with the rest of your businesses from day one.</p>
        <Link href="/admin" className={buttonClass("secondary", "md", "mt-7")}>
          Back to Today
        </Link>
      </div>
    </div>
  );
}
