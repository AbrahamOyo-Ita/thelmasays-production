import { CleaningRequestLoader } from "@/components/public/cleaning-request-loader";
import { pageMetadata } from "@/lib/seo";

export const metadata = pageMetadata({
  title: "Request a clean",
  description: "Request Crystal Clean in three short steps. Get a reference straight away and a clear quote, usually within one working day.",
  path: "/services/crystal-clean/request",
});

export default function RequestPage() {
  return (
    <section className="pt-8 pb-[var(--section-y)] md:pt-16">
      <div className="container-x">
        <div className="mx-auto mb-12 max-w-2xl">
          <p className="eyebrow text-burgundy-700">Crystal Clean</p>
          <h1 className="mt-4 text-h1">Request a clean</h1>
          <p className="mt-4 text-grey-700">Three short steps. No payment now. You get a reference straight away.</p>
        </div>
        <CleaningRequestLoader />
      </div>
    </section>
  );
}
