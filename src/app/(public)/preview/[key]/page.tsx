import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { RenderPage } from "@/components/public/blocks/render";
import { getActor } from "@/lib/auth/actor";
import { getPreview } from "@/domain/cms/service";
import { resolvePage } from "@/domain/cms/public";
import { isPageKey } from "@/domain/cms/pages";

/** WEB-003: the saved draft, rendered exactly like the live page. Editors only; everyone else gets 404. */
export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Preview", robots: { index: false, follow: false, nocache: true } };

export default async function PreviewPage({ params }: { params: Promise<{ key: string }> }) {
  const { key } = await params;
  if (!isPageKey(key)) notFound();
  const actor = await getActor();
  const draft = await getPreview(actor, key).catch(() => null);
  if (!draft) notFound();
  const { doc, media } = await resolvePage(draft.document, draft.seo);
  return <RenderPage doc={doc} media={media} />;
}
