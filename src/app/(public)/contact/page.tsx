import { RenderPage } from "@/components/public/blocks/render";
import { loadPage } from "@/domain/cms/public";
import { cmsMetadata } from "@/lib/cms-metadata";

export const revalidate = 3600;

export function generateMetadata() {
  return cmsMetadata("contact");
}

export default async function ContactPage() {
  const { doc, media } = await loadPage("contact");
  return <RenderPage doc={doc} media={media} />;
}
