import { JsonLd } from "@/components/public/json-ld";
import { RenderPage } from "@/components/public/blocks/render";
import { loadPage } from "@/domain/cms/public";
import { cmsMetadata } from "@/lib/cms-metadata";
import { ld } from "@/lib/seo";

export const revalidate = 3600;

export function generateMetadata() {
  return cmsMetadata("crystal-clean");
}

export default async function CrystalCleanPage() {
  const { doc, media } = await loadPage("crystal-clean");
  return (
    <>
      <JsonLd data={[ld.localBusiness(), ld.breadcrumbs([{ name: "Home", path: "/" }, { name: "Services", path: "/services" }, { name: "Crystal Clean", path: "/services/crystal-clean" }])]} />
      <RenderPage doc={doc} media={media} />
    </>
  );
}
