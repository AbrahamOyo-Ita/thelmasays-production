import { JsonLd } from "@/components/public/json-ld";
import { RenderPage } from "@/components/public/blocks/render";
import { loadPage } from "@/domain/cms/public";
import { cmsMetadata } from "@/lib/cms-metadata";
import { ld } from "@/lib/seo";

export const revalidate = 3600;

export function generateMetadata() {
  return cmsMetadata("about");
}

export default async function AboutPage() {
  const { doc, media } = await loadPage("about");
  return (
    <>
      <JsonLd
        data={[
          ld.person(),
          ld.breadcrumbs([
            { name: "Home", path: "/" },
            { name: "About", path: "/about" },
          ]),
        ]}
      />
      <RenderPage doc={doc} media={media} />
    </>
  );
}
