import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { z } from "@/lib/zod";
import { PageBlocks } from "@/components/public/page-blocks";
import { liveBlocks } from "@/domain/cms/blocks";
import { getPage } from "@/domain/cms/pages";
import { getStaffSession } from "@/lib/auth/staff";

export const metadata: Metadata = { title: "Draft preview", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

/** WEB-003: only a content editor can see the unpublished draft. */
export default async function DraftPreview({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const s = await getStaffSession();
  if (s.mode !== "live") notFound();
  const found = await getPage(s.actor, id);
  if (!found?.rights.write) notFound();
  const p = found.page;
  const blocks = liveBlocks(p.blocks);
  return (
    <main>
      {blocks[0]?.type !== "hero" && <h1 className="container-x pt-10 text-display">{p.title}</h1>}
      <PageBlocks blocks={blocks} events={null} />
    </main>
  );
}
