import { afterAll, describe, expect, it, vi } from "vitest";
import { createHash } from "node:crypto";
import { inviteStaff, loadStaffSettings, removeAccess, resendInvite, revokeInvite } from "@/domain/core/staff-invites";
import type { EmailMessage } from "@/lib/email";
import { adminDb, closeAdmin, createUser, userActor } from "./helpers";

type U = Extract<ReturnType<typeof userActor>, { kind: "user" }>;
const origin = "https://staging.example.test";

afterAll(closeAdmin);

async function gm() {
  const u = await createUser("general_manager", undefined, "Grace Manager");
  return userActor(u, "aal2") as U;
}
const unit = async (slug: string) => (await adminDb().query<{ id: string }>("select id from core.business_units where slug = $1", [slug])).rows[0]!.id;

describe("staff invitations (FND-ID-04)", () => {
  it("commits the invite before the email goes out, with a link on the inviter's site", async () => {
    const actor = await gm();
    const sent: EmailMessage[] = [];
    const sendEmail = vi.fn(async (m: EmailMessage) => {
      // The invite must already be visible to another connection: it was committed first.
      const { rows } = await adminDb().query("select 1 from core.staff_invites where email = $1 and revoked_at is null", [m.to]);
      expect(rows).toHaveLength(1);
      sent.push(m);
    });
    const r = await inviteStaff(actor, { email: " New.Person@Example.test ", roleKey: "field_staff", unitIds: [await unit("crystal-clean")] }, { sendEmail, origin });
    expect(r.email).toBe("new.person@example.test");
    const mail = sent[0]!;
    expect(mail.text).toContain("Grace Manager");
    expect(mail.text).toMatch(/as Field staff for Crystal Clean/i);
    const token = mail.text.match(/invite\?token=([\w-]+)/)![1]!;
    expect(mail.text).toContain(`${origin}/admin/invite?token=`);
    const hash = createHash("sha256").update(token).digest();
    const { rows } = await adminDb().query("select id from core.staff_invites where token_hash = $1", [hash]);
    expect(rows[0]?.id).toBe(r.inviteId);
  });

  it("cancels the invite when the email fails, so no dead link stays pending", async () => {
    const actor = await gm();
    const sendEmail = vi.fn(async () => {
      throw new Error("smtp down");
    });
    await expect(inviteStaff(actor, { email: "fail@example.test", roleKey: "trainer", unitIds: [await unit("crystal-clean")] }, { sendEmail, origin })).rejects.toMatchObject({
      code: "SERVICE_UNAVAILABLE",
    });
    const { rows } = await adminDb().query("select revoked_at from core.staff_invites where email = 'fail@example.test'");
    expect(rows).toHaveLength(1);
    expect(rows[0].revoked_at).not.toBeNull();
  });

  it("resend issues a new link and kills the old one; revoke cancels", async () => {
    const actor = await gm();
    const sendEmail = vi.fn(async () => {});
    // A general manager has staff.invite but not staff.manage: every-business invites are refused.
    await expect(inviteStaff(actor, { email: "again@example.test", roleKey: "content_editor", unitIds: null }, { sendEmail, origin })).rejects.toMatchObject({ code: "FORBIDDEN" });
    const base = await inviteStaff(actor, { email: "again@example.test", roleKey: "content_editor", unitIds: [await unit("crystal-clean")] }, { sendEmail, origin });
    const second = await resendInvite(actor, base.inviteId, { sendEmail, origin });
    const { rows } = await adminDb().query<{ id: string; revoked: boolean }>(
      "select id, revoked_at is not null as revoked from core.staff_invites where email = 'again@example.test' order by created_at",
    );
    expect(rows.filter((r) => !r.revoked).map((r) => r.id)).toEqual([second.inviteId]);
    await revokeInvite(actor, second.inviteId);
    const settings = await loadStaffSettings(actor);
    expect(settings.invites.find((i) => i.email === "again@example.test")).toBeUndefined();
  });

  it("lists invitable roles from the database and refuses owner", async () => {
    const actor = await gm();
    const s = await loadStaffSettings(actor);
    expect(s.canInvite).toBe(true);
    expect(s.roles.map((r) => r.key)).not.toContain("owner");
    await expect(inviteStaff(actor, { email: "boss@example.test", roleKey: "owner", unitIds: [await unit("crystal-clean")] }, { sendEmail: async () => {}, origin })).rejects.toMatchObject({
      code: "FORBIDDEN",
    });
  });

  it("an owner removes access but can never remove the last owner", async () => {
    await adminDb().query("delete from core.staff_memberships m using core.roles r where r.id = m.role_id and r.key = 'owner'");
    const owner = userActor(await createUser("owner", undefined, "Thelma"), "aal2") as U;
    const s = await loadStaffSettings(owner);
    expect(s.canManage).toBe(true);
    const mine = s.staff.find((m) => m.userId === owner.userId)!;
    await expect(removeAccess(owner, mine.id)).rejects.toMatchObject({ code: "VALIDATION_FAILED" });
    const other = await createUser("field_staff", "crystal-clean", "Field Person");
    const theirs = (await loadStaffSettings(owner)).staff.find((m) => m.userId === other.id)!;
    await removeAccess(owner, theirs.id);
    expect((await loadStaffSettings(owner)).staff.find((m) => m.userId === other.id)).toBeUndefined();
  });
});
