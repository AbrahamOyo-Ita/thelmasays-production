import { IntroCurtain } from "@/components/public/intro-curtain";
import { JsonLd } from "@/components/public/json-ld";
import { RenderPage } from "@/components/public/blocks/render";
import { loadPage } from "@/domain/cms/public";
import { cmsMetadata } from "@/lib/cms-metadata";
import { ld } from "@/lib/seo";

// WEB-014: static, refreshed when Thelma publishes. The hourly revalidate is a safety net only.
export const revalidate = 3600;

export function generateMetadata() {
  return cmsMetadata("home");
}

export default async function HomePage() {
  const { doc, media } = await loadPage("home");
  return (
    <>
      <IntroCurtain />
      <JsonLd data={ld.person()} />
      <RenderPage doc={doc} media={media} />
    </>
  );
}
