import type { Metadata } from "next";
import Link from "next/link";
import { requireStaff } from "@/lib/auth/staff";

export const metadata: Metadata = { title: "Settings" };

const LINKS = [
  { href: "/admin/settings/notifications", label: "Notifications and devices", sub: "Quiet hours, morning digest, which alerts reach your phone." },
  { href: "/admin/settings/staff", label: "Staff and invitations", sub: "Invite people and choose what each person can do." },
  { href: "/admin/settings/bank-accounts", label: "Bank accounts for transfers", sub: "The accounts customers see on their pay links." },
  { href: "/admin/settings/crystal-clean", label: "Crystal Clean", sub: "Service areas, quote catalogue, deposit and cancellation rules." },
  { href: "/admin/settings/audit", label: "Audit log", sub: "Who changed what, and when." },
  { href: "/admin/settings/emergency-access", label: "Emergency access", sub: "One hour of access to a business you do not manage. The owner is alerted." },
];

export default async function SettingsPage() {
  await requireStaff();
  return (
    <div className="mx-auto w-full max-w-3xl pt-3 pb-6 md:pt-5">
      <h1 className="font-display text-[1.75rem] leading-tight tracking-[-0.02em] md:text-[2rem]">Settings</h1>
      <ul className="mt-8 flex flex-col gap-3">
        {LINKS.map((l) => (
          <li key={l.href}>
            <Link href={l.href} className="flex min-h-16 items-center justify-between gap-4 rounded-panel bg-white px-5 py-4 shadow-panel hover:text-burgundy-700">
              <span>
                <span className="block font-semibold text-grey-950">{l.label}</span>
                <span className="block text-small text-grey-500">{l.sub}</span>
              </span>
              <span aria-hidden="true">→</span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
