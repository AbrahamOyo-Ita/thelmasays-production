import { JsonLd } from "@/components/public/json-ld";
import { RenderPage } from "@/components/public/blocks/render";
import { loadPage } from "@/domain/cms/public";
import { cmsMetadata } from "@/lib/cms-metadata";
import { ld } from "@/lib/seo";

export const revalidate = 3600;

export function generateMetadata() {
  return cmsMetadata("services");
}

export default async function ServicesPage() {
  const { doc, media } = await loadPage("services");
  return (
    <>
      <JsonLd data={ld.breadcrumbs([{ name: "Home", path: "/" }, { name: "Services", path: "/services" }])} />
      <RenderPage doc={doc} media={media} />
    </>
  );
}
