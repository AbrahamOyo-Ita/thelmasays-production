import type { Metadata } from "next";
import Link from "next/link";
import { InviteForm } from "@/components/admin/staff/invite-form";
import { InviteActions, RemoveAccess } from "@/components/admin/staff/row-actions";
import { requireStaff } from "@/lib/auth/staff";
import { emailConfigured } from "@/lib/email";
import { formatDate, formatTime } from "@/lib/time";
import { loadStaffSettings } from "@/domain/core/staff-invites";

export const metadata: Metadata = { title: "Staff" };
export const dynamic = "force-dynamic";

export default async function StaffPage() {
  const session = await requireStaff();
  const data = session.mode === "live" ? await loadStaffSettings(session.actor) : null;
  const myId = session.mode === "live" ? session.actor.userId : null;

  return (
    <div className="mx-auto w-full max-w-5xl px-4 pt-[max(1.25rem,env(safe-area-inset-top))] pb-10 md:px-8 md:pt-8">
      <Link href="/admin/settings" className="inline-flex min-h-11 items-center gap-2 text-small font-semibold text-burgundy-700">
        <span aria-hidden="true">←</span> Settings
      </Link>
      <h1 className="mt-2 font-display text-[1.75rem] leading-tight tracking-[-0.02em] md:text-[2rem]">Staff</h1>
      <p className="mt-1 text-small text-grey-700">Staff join by invitation only. Each person gets a role for one business, or for every business.</p>

      {session.mode === "demo" && (
        <p className="mt-6 rounded-card bg-porcelain p-5 text-grey-700">Inviting staff opens once sign-in and the database are connected. See docs/SUPABASE-SETUP.md.</p>
      )}
      {data && !data.canInvite && !data.canManage && data.invites.length === 0 && (
        <p className="mt-6 rounded-card bg-porcelain p-5 text-grey-700">Your role cannot invite or manage staff. Ask Thelma or a general manager.</p>
      )}

      {data?.canInvite && (
        <section className="mt-8" aria-labelledby="invite-heading">
          <h2 id="invite-heading" className="font-display text-h3">
            Invite a teammate
          </h2>
          <p className="mt-1 text-small text-grey-700">They get an email with a link that works for 72 hours.</p>
          {!emailConfigured() && (
            <p className="mt-3 rounded-input bg-warning-50 px-4 py-3 text-small text-warning-700">
              Invitation email is not set up yet, so sending will fail. Ask the technical admin to add RESEND_API_KEY and EMAIL_FROM.
            </p>
          )}
          <InviteForm roles={data.roles} units={data.units} canManage={data.canManage} />
        </section>
      )}

      {data && (data.canInvite || data.invites.length > 0) && (
        <section className="mt-10" aria-labelledby="pending-heading">
          <h2 id="pending-heading" className="font-display text-h3">
            Pending invitations
          </h2>
          {data.invites.length ? (
            <ul className="mt-4 divide-y divide-grey-200 rounded-card bg-porcelain px-5">
              {data.invites.map((i) => (
                <li key={i.id} className="flex flex-col gap-2 py-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0 text-small">
                    <span className="block font-semibold break-all text-grey-950">{i.email}</span>
                    <span className="text-grey-700">
                      {i.roleName} · {i.unitNames?.length ? i.unitNames.join(", ") : "Every business"} · Link works until {formatDate(i.expiresAt)}, {formatTime(i.expiresAt)}
                    </span>
                  </div>
                  {(i.mine || data.canManage) && <InviteActions id={i.id} email={i.email} />}
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-3 text-small text-grey-700">No pending invitations.</p>
          )}
        </section>
      )}

      {data?.canManage && (
        <section className="mt-10" aria-labelledby="team-heading">
          <h2 id="team-heading" className="font-display text-h3">
            Current staff
          </h2>
          {data.staff.length ? (
            <ul className="mt-4 divide-y divide-grey-200 rounded-card bg-porcelain px-5">
              {data.staff.map((s) => (
                <li key={s.id} className="flex flex-col gap-2 py-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="text-small">
                    <span className="block font-semibold text-grey-950">
                      {s.name}
                      {s.userId === myId && <span className="font-normal text-grey-500"> (you)</span>}
                    </span>
                    <span className="text-grey-700">
                      {s.roleName} · {s.unitName ?? "Every business"}
                    </span>
                  </div>
                  <RemoveAccess id={s.id} label={`${s.name}, ${s.roleName}${s.unitName ? ` in ${s.unitName}` : ""}`} />
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-3 text-small text-grey-700">No staff yet.</p>
          )}
        </section>
      )}
    </div>
  );
}
