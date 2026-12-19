import type { Metadata } from "next";
import Link from "next/link";
import { ArticleEditor } from "@/components/admin/content/editor";
import { contentRights } from "@/domain/cms/articles";
import { requireStaff } from "@/lib/auth/staff";

export const metadata: Metadata = { title: "New article" };
export const dynamic = "force-dynamic";

export default async function NewArticle() {
  const session = await requireStaff();
  const live = session.mode === "live";
  const canEdit = live ? (await contentRights(session.actor)).write : true;
  return (
    <div className="pt-3 pb-6 md:pt-5">
      <Link href="/admin/content" className="inline-flex min-h-11 items-center text-small font-semibold text-grey-500 hover:text-grey-950">← Content</Link>
      <h1 className="font-display text-[1.75rem] leading-tight tracking-[-0.02em] md:text-[2rem]">New article</h1>
      <p className="mt-1 mb-6 text-small text-grey-500">Starts as a draft. Nothing is public until it is published.</p>
      {canEdit ? (
        <ArticleEditor live={live} canEdit initial={{
          id: "", title: "", slug: "", excerpt: "", body: "", topic: "business", author: "Thelma Benson",
          coverPath: "", coverUrl: null, coverAlt: "", seoTitle: "", seoDescription: "",
        }} />
      ) : (
        <p className="text-small text-grey-500">You need the content editor or publisher role to write articles.</p>
      )}
    </div>
  );
}
