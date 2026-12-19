import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AttendanceSheetForm } from "@/components/admin/training/completion";
import { getAttendanceSheet } from "@/domain/ops/training-completion";
import { requireStaff } from "@/lib/auth/staff";
import { formatDate, formatTime } from "@/lib/time";

export const metadata: Metadata = { title: "Attendance" };
export const dynamic = "force-dynamic";

/** TRN-004: the trainer's phone screen. */
export default async function AttendancePage({ params }: { params: Promise<{ id: string; sessionId: string }> }) {
  const session = await requireStaff();
  if (session.mode !== "live") notFound();
  const { id, sessionId } = await params;
  const sheet = await getAttendanceSheet(session.actor, sessionId);
  if (!sheet || sheet.cohortId !== id) notFound();
  return (
    <div className="mx-auto w-full max-w-2xl pt-3 pb-6 md:pt-5">
      <p className="text-small"><Link href={`/admin/training/cohorts/${id}`} className="text-grey-500 hover:text-burgundy-700">{sheet.programmeTitle}: {sheet.cohortName}</Link></p>
      <h1 className="mt-1 font-display text-[1.75rem] leading-tight tracking-[-0.02em] md:text-[2rem]">{sheet.title}</h1>
      <p className="mt-1 text-small text-grey-500">{formatDate(sheet.startsAt)}, {formatTime(sheet.startsAt)}</p>
      <div className="mt-5">
        {!sheet.open ? (
          <p className="rounded-panel bg-white p-5 text-small text-grey-700 shadow-panel">Attendance opens 1 hour before the session starts.</p>
        ) : sheet.people.length === 0 ? (
          <p className="rounded-panel bg-white p-5 text-small text-grey-700 shadow-panel">Nobody is confirmed for this cohort yet.</p>
        ) : (
          <AttendanceSheetForm sessionId={sheet.id} cohortId={sheet.cohortId} people={sheet.people} />
        )}
      </div>
    </div>
  );
}
