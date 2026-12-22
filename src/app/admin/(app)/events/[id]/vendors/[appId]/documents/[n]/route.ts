import { NextResponse } from "next/server";
import { vendorDocumentUrl } from "@/domain/evt/vendors";
import { getStaffSession } from "@/lib/auth/staff";
import { getFileStore } from "@/lib/storage";

/** Event managers open vendor documents through a 5 minute link. Each view is audited; others get a 404. */
export async function GET(_: Request, { params }: { params: Promise<{ appId: string; n: string }> }) {
  const { appId, n } = await params;
  const s = await getStaffSession();
  const store = getFileStore();
  if (s.mode !== "live" || !store || !/^[12]$/.test(n)) return new NextResponse("Not found", { status: 404 });
  const url = await vendorDocumentUrl(s.actor, appId, Number(n) - 1, store).catch(() => null);
  if (!url) return new NextResponse("Not found", { status: 404 });
  return NextResponse.redirect(url, { headers: { "cache-control": "no-store", "referrer-policy": "no-referrer" } });
}
