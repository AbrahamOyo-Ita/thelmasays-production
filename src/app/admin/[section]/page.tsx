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
    <div className="mx-auto max-w-xl px-4 pt-[max(1.25rem,env(safe-area-inset-top))] pb-10 md:px-8 md:pt-8">
      <h1 className="font-display text-[2rem] leading-tight tracking-[-0.02em]">{s.title}</h1>
      <div className="mt-8 rounded-card bg-porcelain p-8 text-center">
        <p className="font-semibold">Arrives in {s.when}</p>
        <p className="mt-2 text-small text-grey-700">{s.body}</p>
        <Link href="/admin" className={buttonClass("secondary", "md", "mt-6")}>
          Back to Today
        </Link>
      </div>
    </div>
  );
}
