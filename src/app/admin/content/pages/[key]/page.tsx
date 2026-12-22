import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getActor } from "@/lib/auth/actor";
import { editorMedia, getEntry } from "@/domain/cms/service";
import { mediaInPage, settingsSpecs } from "@/domain/cms/pages";
import { collectMedia } from "@/domain/cms/fields";
import { guard } from "@/components/admin/content/access";
import { PageEditor } from "@/components/admin/content/page-editor";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ key: string }> }): Promise<Metadata> {
  const { key } = await params;
  return { title: key === "site" ? "Site settings" : "Edit page" };
}

export default async function EditPage({ params, searchParams }: { params: Promise<{ key: string }>; searchParams: Promise<{ section?: string }> }) {
  const { key } = await params;
  const { section } = await searchParams;
  if (!/^[a-z0-9-]{1,40}$/.test(key)) notFound();
  const r = await guard(async () => {
    const actor = await getActor();
    const data = await getEntry(actor, key);
    const refs = new Set<string>();
    if (data.kind === "page") for (const m of mediaInPage(data.document, data.seo)) refs.add(m);
    else {
      collectMedia(settingsSpecs, data.document as Record<string, unknown>, refs);
      if (data.seo.image) refs.add(data.seo.image);
    }
    return { data, media: await editorMedia(actor, [...refs]) };
  });
  if (!r.ok) return r.view;
  const { data, media } = r.data;
  const known = data.kind === "page" ? data.document.blocks.some((b) => b.id === section) || section === "seo" : section === "settings";
  const initialSection = section && known ? section : undefined;
  return data.kind === "page" ? (
    <PageEditor kind="page" pageKey={data.key} entry={data.entry} canPublish={data.canPublish} document={data.document} seo={data.seo} media={media} initialSection={initialSection} />
  ) : (
    <PageEditor kind="settings" pageKey="site" entry={data.entry} canPublish={data.canPublish} document={data.document} seo={data.seo} media={media} initialSection={initialSection} />
  );
}
