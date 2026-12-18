import type { Metadata } from "next";
import Link from "next/link";
import { adminSidebar, adminTabs } from "@/components/admin/nav";

export const metadata: Metadata = { title: "More" };

/** Mobile "More" tab: everything not in the tab bar, one tap away (PRD §6). */
export default function MorePage() {
  const inTabs = new Set<string>(adminTabs.map((t) => t.href));
  const items = adminSidebar.filter((i) => !inTabs.has(i.href));
  return (
    <div className="mx-auto max-w-xl px-4 pt-[max(1.25rem,env(safe-area-inset-top))] pb-10 md:px-8 md:pt-8">
      <h1 className="font-display text-[2rem] leading-tight tracking-[-0.02em]">More</h1>
      <ul className="mt-6 divide-y divide-grey-200 rounded-card bg-porcelain">
        {items.map((i) => (
          <li key={i.href}>
            <Link href={i.href} className="flex min-h-14 items-center justify-between px-5 font-semibold transition-colors duration-[200ms] hover:text-burgundy-700">
              {i.label}
              <span aria-hidden="true" className="text-grey-500">→</span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
