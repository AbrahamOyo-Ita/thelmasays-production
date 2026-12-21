import type { Metadata } from "next";
import Link from "next/link";
import { requireStaff } from "@/lib/auth/staff";
import { withTx } from "@/lib/db/server";
import { Panel, PanelTitle } from "@/components/admin/dashboard/panel";
import { DemoLabel } from "@/components/ui/labels";
import { CoachingSessionForm, type SessionDefaults } from "@/components/admin/coaching-session-form";

export const metadata: Metadata = { title: "Coaching sessions" };
export const dynamic = "force-dynamic";
export default async function CoachingSettingsPage() {
  const session = await requireStaff();
  const types = session.mode === "live" ? await withTx(session.actor, async (tx) => {
    const { rows } = await tx.query<SessionDefaults>(`select key,name,description,duration_minutes,mode::text,
      fee_kobo,fee_approved,minimum_notice_minutes,buffer_before_minutes,buffer_after_minutes,hold_minutes,
      prep_notes,cancellation_policy,reschedule_cutoff_hours,enquiry_only,active
      from ops.coaching_session_types order by name`);
    return rows;
  }) : [];
  return <div className="pt-3 pb-6 md:pt-5">
    <Link href="/admin/operations" className="text-small font-semibold text-burgundy-700">← Operations</Link>
    <div className="mt-4 flex items-center gap-3"><h1 className="font-display text-[1.75rem] md:text-[2rem]">Coaching sessions</h1>{session.mode !== "live" && <DemoLabel />}</div>
    <p className="mt-1 text-small text-grey-500">Set the fee only after Thelma approves it. Enquiry-only sessions skip checkout.</p>
    <div className="mt-6 grid gap-5"><Panel><PanelTitle>Add session type</PanelTitle><CoachingSessionForm /></Panel>
      {types.map((type) => <Panel key={type.key}><PanelTitle>{type.name}</PanelTitle><CoachingSessionForm defaults={type} /></Panel>)}
    </div>
  </div>;
}
