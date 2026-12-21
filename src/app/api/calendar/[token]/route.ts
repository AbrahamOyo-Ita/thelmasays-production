import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { withTx } from "@/lib/db/server";

export const dynamic = "force-dynamic";
const stamp = (date: Date) => date.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}Z$/, "Z");
export async function GET(_: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(token)) return new NextResponse("Not found", { status: 404 });
  const hash = createHash("sha256").update(token).digest();
  const rows = await withTx({ kind: "service" }, async (tx) => {
    const { rows } = await tx.query<{ id: string; kind: string; starts_at: Date; ends_at: Date }>(
      "select * from ops.fn_public_calendar_feed($1)", [hash]);
    const valid = await tx.query<{ valid: boolean }>(
      "select exists(select 1 from ops.calendar_feed_secrets where id=true and token_hash=$1) valid", [hash]);
    return valid.rows[0]?.valid ? rows : null;
  });
  if (!rows) return new NextResponse("Not found", { status: 404 });
  const now = stamp(new Date());
  const events = rows.flatMap((r) => ["BEGIN:VEVENT", `UID:${r.id}@thelmasays.business`, `DTSTAMP:${now}`,
    `DTSTART:${stamp(r.starts_at)}`, `DTEND:${stamp(r.ends_at)}`, `SUMMARY:${r.kind.replaceAll("_", " ")}`,
    "END:VEVENT"]);
  return new NextResponse(["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//ThelmaSays//Shared Calendar//EN",
    "CALSCALE:GREGORIAN", ...events, "END:VCALENDAR", ""].join("\r\n"), {
    headers: { "Content-Type": "text/calendar; charset=utf-8", "Cache-Control": "private, no-store" },
  });
}
