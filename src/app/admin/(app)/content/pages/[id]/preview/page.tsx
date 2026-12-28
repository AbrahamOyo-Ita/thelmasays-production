import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "@/lib/zod";
import { DraftPreviewFrame } from "@/components/admin/pages/draft-preview-frame";
import { getPage } from "@/domain/cms/pages";
import { requireStaff } from "@/lib/auth/staff";

export const metadata: Metadata = { title: "Preview draft", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function PreviewPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const s = await requireStaff();
  if (s.mode !== "live") notFound();
  const found = await getPage(s.actor, id);
  if (!found?.rights.write) notFound();
  return (
    <div className="pt-3 pb-6 md:pt-5">
      <p className="text-small"><Link href={`/admin/content/pages/${id}`} className="text-burgundy-700 underline underline-offset-4">Back to editor</Link></p>
      <h1 className="mt-2 font-display text-[2rem]">Preview: {found.page.title}</h1>
      <p className="mt-1 text-small text-grey-500">This shows the saved draft. It is visible only to content staff.</p>
      <DraftPreviewFrame src={`/preview/${id}`} title={found.page.title} />
    </div>
  );
}
