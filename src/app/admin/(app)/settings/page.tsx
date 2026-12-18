import type { Metadata } from "next";
import Link from "next/link";
import { requireStaff } from "@/lib/auth/staff";

export const metadata: Metadata = { title: "Settings" };

export default async function SettingsPage() {
  await requireStaff();
  return (
    <div className="mx-auto w-full max-w-3xl px-4 pt-[max(1.25rem,env(safe-area-inset-top))] pb-10 md:px-8 md:pt-8">
      <h1 className="font-display text-[1.75rem] leading-tight tracking-[-0.02em] md:text-[2rem]">Settings</h1>
      <Link href="/admin/settings/staff" className="mt-8 flex min-h-16 items-center justify-between rounded-card bg-porcelain px-5 font-semibold text-grey-950 hover:text-burgundy-700">
        <span>Staff and invitations</span>
        <span aria-hidden="true">→</span>
      </Link>
    </div>
  );
}
