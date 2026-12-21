import { ProductionBriefForm } from "@/components/public/production-brief-form";
import { pageMetadata } from "@/lib/seo";

export const metadata = pageMetadata({ title: "Share a production brief",
  description: "Tell ThelmaSays Productions about your project and share up to five reference files.",
  path: "/work-with-thelma/productions" });

export default function ProductionsBriefPage() {
  return <section className="pt-8 pb-[var(--section-y)] md:pt-16"><div className="container-x">
    <div className="mx-auto mb-12 max-w-2xl"><p className="eyebrow text-burgundy-700">ThelmaSays Productions</p>
      <h1 className="mt-4 text-h1">Share a production brief</h1>
      <p className="mt-4 text-grey-700">Tell us what you need, your deadline and your budget range. You can attach up to five reference files.</p>
    </div><div className="mx-auto max-w-3xl"><ProductionBriefForm /></div>
  </div></section>;
}
