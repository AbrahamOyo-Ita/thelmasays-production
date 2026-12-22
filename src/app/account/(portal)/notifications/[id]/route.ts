import { NextResponse } from "next/server";
import { openNotification } from "@/domain/ntf/inbox";
import { getCustomerSession } from "@/lib/auth/customer";
import { accountSignInFor } from "@/lib/auth/customer-gate";

/** Opening an update marks it read, then goes where it points. Someone else's id lands on the list and reveals nothing. */
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const base = new URL(request.url);
  const s = await getCustomerSession();
  if (s.mode === "signed_out") return NextResponse.redirect(new URL(accountSignInFor(`/account/notifications/${id}`), base));
  if (s.mode !== "live") return NextResponse.redirect(new URL("/account/notifications", base));
  const link = await openNotification(s.actor, id).catch(() => null);
  const safe = link && link.startsWith("/account") && !link.startsWith(`/account/notifications/`) ? link : "/account/notifications";
  return NextResponse.redirect(new URL(safe, base));
}
