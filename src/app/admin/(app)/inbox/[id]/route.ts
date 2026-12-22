import { NextResponse } from "next/server";
import { openNotification } from "@/domain/ntf/inbox";
import { getStaffSession } from "@/lib/auth/staff";
import { SIGN_IN, withNext } from "@/lib/auth/gate";

/**
 * Push and inbox links land here: record "opened" (NTF-009), then go to the record.
 * Someone else's notification, or a stale one, lands on the inbox and reveals nothing.
 */
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const base = new URL(request.url);
  const session = await getStaffSession();
  if (session.mode === "blocked") return NextResponse.redirect(new URL(withNext(SIGN_IN, `/admin/inbox/${id}`), base));
  if (session.mode !== "live") return NextResponse.redirect(new URL("/admin/inbox", base));
  const link = await openNotification(session.actor, id).catch(() => null);
  return NextResponse.redirect(new URL(link && link.startsWith("/admin") ? link : "/admin/inbox", base));
}
