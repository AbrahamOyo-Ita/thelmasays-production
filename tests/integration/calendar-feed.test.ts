import { createHash, randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import { GET } from "@/app/api/calendar/[token]/route";
import { withTx } from "@/lib/db/server";
import { adminDb, createUser, userActor } from "./helpers";

describe("revocable calendar feed", () => {
  it("requires owner rotation, includes confirmed generic events, and revokes old URLs", async () => {
    const owner = await createUser("owner");
    const manager = await createUser("general_manager");
    const token = randomUUID();
    const hash = createHash("sha256").update(token).digest();
    const rotate = (actor: ReturnType<typeof userActor>, value: Buffer) => withTx(actor,
      (tx) => tx.query("select ops.fn_rotate_calendar_feed($1)", [value]));
    await expect(rotate(userActor(manager,"aal2"), hash)).rejects.toMatchObject({ code: "FORBIDDEN" });
    await rotate(userActor(owner,"aal2"), hash);
    const resource = await adminDb().query<{ id: string }>("select id from ops.resources where key='thelma'");
    await adminDb().query(`insert into ops.resource_reservations(resource_id,kind,status,starts_at,ends_at,protected_during)
      values($1,'personal','confirmed','2027-05-10 10:00+01','2027-05-10 11:00+01',
      tstzrange('2027-05-10 10:00+01','2027-05-10 11:00+01','[)'))`, [resource.rows[0]!.id]);
    const feed = await GET(new Request(`http://localhost/api/calendar/${token}`), { params: Promise.resolve({ token }) });
    const body = await feed.text();
    expect(feed.status).toBe(200);
    expect(body).toContain("SUMMARY:personal");
    expect(body).not.toContain("customer");
    const replacement = randomUUID();
    await rotate(userActor(owner,"aal2"), createHash("sha256").update(replacement).digest());
    const revoked = await GET(new Request(`http://localhost/api/calendar/${token}`), { params: Promise.resolve({ token }) });
    expect(revoked.status).toBe(404);
  });
});
