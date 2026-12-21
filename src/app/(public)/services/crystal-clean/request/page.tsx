import { CleaningRequestLoader } from "@/components/public/cleaning-request-loader";
import { pageMetadata } from "@/lib/seo";
import { databaseConfigured, withTx } from "@/lib/db/server";
import { AREA_OTHER, SERVICE_AREAS } from "@/domain/ops/cleaning-options";

export const metadata = pageMetadata({
  title: "Request a clean",
  description: "Request Crystal Clean in three short steps. Get a reference straight away and a clear quote, usually within one working day.",
  path: "/services/crystal-clean/request",
});

export default async function RequestPage() {
  const live = databaseConfigured();
  const areas = live ? await withTx({ kind: "anon" }, async (tx) => {
    const { rows } = await tx.query<{ area: string }>("select area from core.fn_public_service_areas('crystal-clean')");
    return [...rows.map((r) => r.area), AREA_OTHER];
  }) : SERVICE_AREAS;
  return (
    <section className="pt-8 pb-[var(--section-y)] md:pt-16">
      <div className="container-x">
        <div className="mx-auto mb-12 max-w-2xl">
          <p className="eyebrow text-burgundy-700">Crystal Clean</p>
          <h1 className="mt-4 text-h1">Request a clean</h1>
          <p className="mt-4 text-grey-700">Three short steps. No payment now. You get a reference straight away.</p>
        </div>
        <CleaningRequestLoader areas={areas} demoAreas={!live} />
      </div>
    </section>
  );
}
