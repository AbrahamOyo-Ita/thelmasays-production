import { JsonLd } from "@/components/public/json-ld";
import { RenderPage } from "@/components/public/blocks/render";
import { loadPage } from "@/domain/cms/public";
import { cmsMetadata } from "@/lib/cms-metadata";
import { ld } from "@/lib/seo";

export const revalidate = 3600;

export function generateMetadata() {
  return cmsMetadata("work-with-thelma");
}

export default async function WorkWithThelmaPage() {
  const { doc, media } = await loadPage("work-with-thelma");
  const services = doc.blocks.flatMap((b) => (b.type === "personal_services" && !b.hidden ? b.items : []));
  return (
    <>
      <JsonLd
        data={[
          ...services.map((s) => ld.service({ name: `${s.name} with Thelma Benson`, description: s.promise, path: `/work-with-thelma#${s.anchor}`, serviceType: s.name })),
          ld.breadcrumbs([
            { name: "Home", path: "/" },
            { name: "Work with Thelma", path: "/work-with-thelma" },
          ]),
        ]}
      />
      <RenderPage doc={doc} media={media} />
    </>
  );
}
