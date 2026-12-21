import type { Metadata } from "next";
import Link from "next/link";
import { requireStaff } from "@/lib/auth/staff";

export const metadata: Metadata = { title: "Settings" };

export default async function SettingsPage() {
  await requireStaff();
  return (
    <div className="mx-auto w-full max-w-3xl pt-3 pb-6 md:pt-5">
      <h1 className="font-display text-[1.75rem] leading-tight tracking-[-0.02em] md:text-[2rem]">Settings</h1>
      <Link href="/admin/settings/staff" className="mt-8 flex min-h-16 items-center justify-between rounded-panel bg-white shadow-panel px-5 font-semibold text-grey-950 hover:text-burgundy-700">
        <span>Staff and invitations</span>
        <span aria-hidden="true">→</span>
      </Link>
      <Link href="/admin/settings/crystal-clean" className="mt-3 flex min-h-16 items-center justify-between rounded-panel bg-white px-5 font-semibold text-grey-950 shadow-panel hover:text-burgundy-700">
        <span>Crystal Clean</span><span aria-hidden="true">→</span>
      </Link>
      <Link href="/admin/settings/bank-accounts" className="mt-3 flex min-h-16 items-center justify-between rounded-panel bg-white shadow-panel px-5 font-semibold text-grey-950 hover:text-burgundy-700">
        <span>Bank accounts for transfers</span>
        <span aria-hidden="true">→</span>
      </Link>
    </div>
  );
}
