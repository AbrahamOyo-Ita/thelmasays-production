import { NextResponse } from "next/server";
import { loadAnnouncement } from "@/domain/cms/site-content";

/** WEB-013: the live banner, read by the client so static pages pick it up within a minute. */
export const revalidate = 60;

export async function GET() {
  try {
    const a = await loadAnnouncement();
    return NextResponse.json({ announcement: a && { message: a.message, href: a.linkHref, label: a.linkLabel, endsAt: a.endsAt.toISOString() } });
  } catch {
    return NextResponse.json({ announcement: null });
  }
}
