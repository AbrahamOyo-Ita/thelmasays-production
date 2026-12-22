import { RenderPage } from "@/components/public/blocks/render";
import { loadPage } from "@/domain/cms/public";
import { cmsMetadata } from "@/lib/cms-metadata";

export const revalidate = 3600;

export function generateMetadata() {
  return cmsMetadata("herhaven");
}

export default async function Page() {
  const { doc, media } = await loadPage("herhaven");
  return <RenderPage doc={doc} media={media} />;
}
