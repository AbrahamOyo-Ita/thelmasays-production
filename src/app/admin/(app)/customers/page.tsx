import type { Metadata } from "next";
import Link from "next/link";
import { Panel, PanelTitle } from "@/components/admin/dashboard/panel";
import { Input } from "@/components/ui/field";
import { Button } from "@/components/ui/button";
import { listCustomers } from "@/domain/crm/customers";
import { requireStaff } from "@/lib/auth/staff";
import { formatDate } from "@/lib/time";

export const metadata: Metadata = { title: "Customers" };
export const dynamic = "force-dynamic";

/** FND-CRM-01: one record per person across every business you work in. */
export default async function CustomersPage({ searchParams }: { searchParams: Promise<{ q?: string; page?: string }> }) {
  const session = await requireStaff();
  if (session.mode !== "live") {
    return (
      <div className="pt-5">
        <h1 className="font-display text-[2rem]">Customers</h1>
        <p className="mt-2 text-small text-grey-500">Customers appear here once the database is connected. Every enquiry, booking, ticket and invoice links to one record per person.</p>
        <Link href="/admin/enquiries" className="mt-4 inline-flex min-h-11 items-center text-small font-semibold text-burgundy-700 underline underline-offset-4">See the demo enquiries</Link>
      </div>
    );
  }
  const sp = await searchParams;
  const q = (sp.q ?? "").slice(0, 80);
  const page = Math.max(0, Math.min(1000, Number.parseInt(sp.page ?? "0", 10) || 0));
  const { rows, more, duplicates } = await listCustomers(session.actor, q, page);
  const link = (p: number) => `/admin/customers?${new URLSearchParams({ ...(q ? { q } : {}), ...(p ? { page: String(p) } : {}) })}`;

  return (
    <div className="pt-3 pb-6 md:pt-5">
      <header>
        <h1 className="font-display text-[1.75rem] leading-tight tracking-[-0.02em] md:text-[2rem]">Customers</h1>
        <p className="mt-1 text-small text-grey-500">Everyone who has enquired, booked, registered or bought a ticket in the businesses you work in.</p>
      </header>
      {duplicates > 0 && (
        <p className="mt-4 rounded-card bg-warning-50 p-3 text-small text-warning-700">
          {duplicates === 1 ? "1 possible duplicate is" : `${duplicates} possible duplicates are`} waiting. Open a customer with a match to merge or dismiss.
        </p>
      )}
      <Panel aria-labelledby="customers-title" className="mt-6">
        <PanelTitle id="customers-title" sub="Most recent activity first.">All customers</PanelTitle>
        <form role="search" method="get" className="mt-4 flex gap-2">
          <label htmlFor="customer-q" className="sr-only">Search by name, email or phone</label>
          <Input id="customer-q" name="q" type="search" defaultValue={q} placeholder="Name, email or phone" className="flex-1" />
          <Button type="submit" variant="secondary">Search</Button>
        </form>
        {rows.length === 0 ? (
          <p className="mt-6 rounded-card bg-porcelain p-6 text-center text-small text-grey-500">
            {q ? `No customers match "${q}".` : "No customers yet. They appear with the first enquiry or booking."}
          </p>
        ) : (
          <ul className="mt-3 divide-y divide-grey-200">
            {rows.map((c) => (
              <li key={c.id} className="relative grid grid-cols-[minmax(0,1fr)_auto] items-center gap-4 rounded-tile px-2 py-3 hover:bg-pink-50">
                <div className="min-w-0">
                  <Link href={`/admin/customers/${c.id}`} className="block truncate font-semibold after:absolute after:inset-0 after:content-['']">
                    {c.name}{c.hasAccount && <span className="ml-2 rounded-pill bg-pink-50 px-2 py-0.5 text-micro font-semibold text-burgundy-700">Account</span>}
                  </Link>
                  <p className="truncate text-micro text-grey-500">{[c.email, c.phone].filter(Boolean).join(" · ")}</p>
                </div>
                <div className="text-right text-micro text-grey-500">
                  <p className="truncate">{c.units.join(", ") || "No enquiries"}</p>
                  <p>{formatDate(c.lastActivityAt)}</p>
                </div>
              </li>
            ))}
          </ul>
        )}
        {(page > 0 || more) && (
          <nav aria-label="Pages" className="mt-4 flex justify-between">
            {page > 0 ? <Link href={link(page - 1)} className="inline-flex min-h-11 items-center text-small font-semibold text-burgundy-700">← Newer</Link> : <span />}
            {more && <Link href={link(page + 1)} className="inline-flex min-h-11 items-center text-small font-semibold text-burgundy-700">Older →</Link>}
          </nav>
        )}
      </Panel>
    </div>
  );
}
