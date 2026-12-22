import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { endBreakGlassAction } from "./actions";
import { OpenBreakGlassForm } from "@/components/admin/break-glass/open-form";
import { Panel, PanelTitle } from "@/components/admin/dashboard/panel";
import { Button } from "@/components/ui/button";
import { DemoLabel, StatusBadge } from "@/components/ui/labels";
import { getBreakGlass, type BreakGlassView } from "@/domain/core/break-glass";
import { requireStaff } from "@/lib/auth/staff";
import { formatDate, formatTime } from "@/lib/time";

export const metadata: Metadata = { title: "Emergency access" };
export const dynamic = "force-dynamic";

function demoView(): BreakGlassView {
  const t = Date.now();
  return {
    canOpen: true, isOwner: true,
    units: [{ id: "00000000-0000-4000-8000-0000000000c1", name: "Coaching" }, { id: "00000000-0000-4000-8000-0000000000c2", name: "Training" }],
    grants: [
      { id: "d1", userName: "Demo manager", mine: false, unitId: "u", unitName: "Training", reason: "Demo reason: the training manager is unreachable and a customer is waiting.", createdAt: new Date(t - 20 * 60_000), expiresAt: new Date(t + 40 * 60_000), endedAt: null, active: true },
      { id: "d2", userName: "Demo manager", mine: false, unitId: "u", unitName: "Coaching", reason: "Demo reason: covering a booking change.", createdAt: new Date(t - 3 * 86_400_000), expiresAt: new Date(t - 3 * 86_400_000 + 3_600_000), endedAt: null, active: false },
    ],
  };
}

export default async function EmergencyAccessPage() {
  const session = await requireStaff();
  if (session.mode === "unavailable") return null;
  const demo = session.mode === "demo";
  const v = demo ? demoView() : await getBreakGlass(session.actor);
  if (!v.canOpen && v.grants.length === 0) notFound();
  const active = v.grants.filter((g) => g.active);
  const past = v.grants.filter((g) => !g.active);

  return (
    <div className="mx-auto w-full max-w-4xl pt-3 pb-6 md:pt-5">
      <p className="text-small"><Link href="/admin/settings" className="text-grey-500 hover:text-burgundy-700">Settings</Link></p>
      <header className="mt-1 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-[1.75rem] leading-tight tracking-[-0.02em] md:text-[2rem]">Emergency access</h1>
          <p className="mt-1 max-w-2xl text-small text-grey-500">
            For when you must act in a business you do not manage. You get its manager permissions for 1 hour, never money, private notes or candidate files. The owner is alerted at once.
          </p>
        </div>
        {demo && <DemoLabel />}
      </header>

      <div className="mt-6 grid gap-5 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        {v.canOpen && (
          <Panel aria-labelledby="open-title">
            <PanelTitle id="open-title" sub="Needs two-step sign-in and a sign-in in the last 10 minutes.">Open access</PanelTitle>
            <div className="mt-5">
              {v.units.length === 0 ? <p className="text-small text-grey-700">You already manage every business.</p> : <OpenBreakGlassForm units={v.units} />}
            </div>
          </Panel>
        )}
        <Panel aria-labelledby="grants-title" className={v.canOpen ? undefined : "lg:col-span-2"}>
          <PanelTitle id="grants-title" sub="Access cannot be extended. A new hour needs a new reason.">Active now</PanelTitle>
          {active.length === 0 ? (
            <p className="mt-5 text-small text-grey-700">No emergency access is open.</p>
          ) : (
            <ul className="mt-5 flex flex-col gap-3">
              {active.map((g) => (
                <li key={g.id} className="rounded-card bg-danger-50/60 p-4">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <p className="font-semibold">{g.userName} · {g.unitName}</p>
                    <StatusBadge status="danger">Open until {formatTime(g.expiresAt)}</StatusBadge>
                  </div>
                  <p className="mt-2 text-small text-grey-700">{g.reason}</p>
                  {(g.mine || v.isOwner) && !demo && (
                    <form action={endBreakGlassAction} className="mt-3">
                      <input type="hidden" name="grantId" value={g.id} />
                      <Button type="submit" variant="secondary">{g.mine ? "End my access now" : "End this access now"}</Button>
                    </form>
                  )}
                </li>
              ))}
            </ul>
          )}
          {past.length > 0 && (
            <>
              <h3 className="mt-7 text-small font-semibold text-grey-950">Earlier</h3>
              <ul className="mt-3 flex flex-col divide-y divide-grey-200">
                {past.map((g) => (
                  <li key={g.id} className="py-3">
                    <p className="text-small font-semibold">{g.userName} · {g.unitName}</p>
                    <p className="text-micro text-grey-500">{formatDate(g.createdAt)}, {formatTime(g.createdAt)} · {g.endedAt ? `ended early at ${formatTime(g.endedAt)}` : "ran the full hour"}</p>
                    <p className="mt-1 text-small text-grey-700">{g.reason}</p>
                  </li>
                ))}
              </ul>
            </>
          )}
        </Panel>
      </div>
    </div>
  );
}
