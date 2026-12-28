import { NextResponse } from "next/server";
import { z } from "@/lib/zod";
import { cvLink } from "@/domain/rec/recruitment";
import { getStaffSession } from "@/lib/auth/staff";
import { getFileStore } from "@/lib/storage";

/** REC-103: recruiters open a CV through a 5 minute link. Each view is audited; anyone else gets a 404. */
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const s = await getStaffSession();
  const store = getFileStore();
  if (s.mode !== "live" || !store || !z.uuid().safeParse(id).success) return new NextResponse("Not found", { status: 404 });
  const url = await cvLink(s.actor, id, store);
  if (!url) return new NextResponse("Not found", { status: 404 });
  return NextResponse.redirect(url, { headers: { "cache-control": "no-store", "referrer-policy": "no-referrer" } });
}
