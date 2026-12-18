import Link from "next/link";
import { buttonClass } from "@/components/ui/button";

export default function AdminNotFound() {
  return (
    <div className="mx-auto max-w-xl px-4 pt-10 pb-10 md:px-8">
      <div className="rounded-card bg-porcelain p-8 text-center">
        <h1 className="font-display text-[1.75rem] leading-tight">We could not find that</h1>
        <p className="mt-2 text-small text-grey-700">It may have been merged, removed, or you may not have access to it. Check the link or go back to your list.</p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <Link href="/admin/enquiries" className={buttonClass("primary", "md")}>
            Back to enquiries
          </Link>
          <Link href="/admin" className={buttonClass("ghost", "md")}>
            Go to Today
          </Link>
        </div>
      </div>
    </div>
  );
}
