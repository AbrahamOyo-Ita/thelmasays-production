import { NextResponse } from "next/server";
import { z } from "@/lib/zod";
import { sharedCvLink } from "@/domain/rec/recruitment";
import { getCustomerSession } from "@/lib/auth/customer";
import { getFileStore } from "@/lib/storage";

/** REC-206: an employer opens a CV shared with them, through a 5 minute link. Audited; anyone else gets a 404. */
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const s = await getCustomerSession();
  const store = getFileStore();
  if (s.mode !== "live" || !store || !z.uuid().safeParse(id).success) return new NextResponse("Not found", { status: 404 });
  const url = await sharedCvLink(s.actor, id, store);
  if (!url) return new NextResponse("Not found", { status: 404 });
  return NextResponse.redirect(url, { headers: { "cache-control": "no-store", "referrer-policy": "no-referrer" } });
}
