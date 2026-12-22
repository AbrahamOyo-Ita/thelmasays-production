import { NextResponse } from "next/server";
import { applicationFileUrl } from "@/domain/ops/herhaven";
import { getStaffSession } from "@/lib/auth/staff";
import { getFileStore } from "@/lib/storage";

/** Reviewers open uploaded files through a 5 minute link. Each view is audited; others get a 404. */
export async function GET(_: Request, { params }: { params: Promise<{ id: string; field: string }> }) {
  const { id, field } = await params;
  const s = await getStaffSession();
  const store = getFileStore();
  if (s.mode !== "live" || !store || !/^[a-z][a-z0-9_]{0,39}$/.test(field)) return new NextResponse("Not found", { status: 404 });
  const url = await applicationFileUrl(s.actor, id, field, store).catch(() => null);
  if (!url) return new NextResponse("Not found", { status: 404 });
  return NextResponse.redirect(url, { headers: { "cache-control": "no-store", "referrer-policy": "no-referrer" } });
}
