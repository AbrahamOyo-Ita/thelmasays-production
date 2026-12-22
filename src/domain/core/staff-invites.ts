import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { DomainError } from "@/lib/db/errors";
import { withTx, type Actor } from "@/lib/db/server";
import type { SendEmail } from "@/lib/email";

type UserActor = Extract<Actor, { kind: "user" }>;
export type InviteDeps = { sendEmail: SendEmail; origin: string };

function newToken() {
  const token = randomBytes(32).toString("base64url");
  return { token, hash: createHash("sha256").update(token).digest() };
}

/**
 * FND-ID-04. The invite is committed first and the email sent after, so nobody ever receives a link that
 * does not exist. If the email fails, the invite is cancelled and the inviter is told to try again.
 */
export async function inviteStaff(
  actor: UserActor,
  input: { email: string; roleKey: string; unitIds: string[] | null },
  deps: InviteDeps,
): Promise<{ inviteId: string; email: string }> {
  const { token, hash } = newToken();
  const created = await withTx(actor, async (tx) => {
    const { rows } = await tx.query<{ id: string }>("select core.fn_create_invite($1, $2, $3::uuid[], $4) as id", [
      input.email,
      input.roleKey,
      input.unitIds,
      hash,
    ]);
    const id = rows[0]!.id;
    const info = await tx.query<{ email: string; role_name: string; unit_names: string[] | null; inviter: string | null }>(
      `select i.email, r.name as role_name,
              (select array_agg(u.name order by u.name) from core.business_units u where u.id = any (i.business_unit_ids)) as unit_names,
              (select full_name from core.profiles where id = auth.uid()) as inviter
       from core.staff_invites i join core.roles r on r.id = i.role_id where i.id = $1`,
      [id],
    );
    return { id, ...info.rows[0]! };
  });

  const where = created.unit_names?.length ? created.unit_names.join(", ") : "every ThelmaSays business";
  const link = `${deps.origin}/admin/invite?token=${token}`;
  try {
    await deps.sendEmail({
      to: created.email,
      subject: "You are invited to join the ThelmaSays team",
      text: [
        `Hello,`,
        ``,
        `${created.inviter ?? "The ThelmaSays team"} has invited you to join ThelmaSays Business as ${created.role_name} for ${where}.`,
        ``,
        `Accept your invitation: ${link}`,
        ``,
        `This link works for 72 hours and only for ${created.email}.`,
        `If you did not expect this email, you can ignore it.`,
      ].join("\n"),
    });
  } catch (error) {
    await withTx(actor, (tx) => tx.query("select core.fn_revoke_invite($1)", [created.id])).catch(() => {});
    const reason = error instanceof DomainError && error.message.startsWith("Email is not set up") ? error.message : "We could not send the email.";
    throw new DomainError("SERVICE_UNAVAILABLE", `${reason} The invitation was cancelled, so try again.`);
  }
  return { inviteId: created.id, email: created.email };
}

/** Sends a fresh link for a pending invitation. The old link stops working. */
export async function resendInvite(actor: UserActor, inviteId: string, deps: InviteDeps) {
  const prior = await withTx(actor, async (tx) => {
    const { rows } = await tx.query<{ email: string; role_key: string; business_unit_ids: string[] | null; accepted_at: Date | null }>(
      "select i.email, r.key as role_key, i.business_unit_ids, i.accepted_at from core.staff_invites i join core.roles r on r.id = i.role_id where i.id = $1",
      [inviteId],
    );
    return rows[0];
  });
  if (!prior) throw new DomainError("NOT_FOUND", "Invitation not found.");
  if (prior.accepted_at) throw new DomainError("VALIDATION_FAILED", "This invitation was already accepted.");
  return inviteStaff(actor, { email: prior.email, roleKey: prior.role_key, unitIds: prior.business_unit_ids }, deps);
}

export async function revokeInvite(actor: UserActor, inviteId: string) {
  await withTx(actor, (tx) => tx.query("select core.fn_revoke_invite($1)", [inviteId]));
}

export async function removeAccess(actor: UserActor, membershipId: string) {
  await withTx(actor, (tx) => tx.query("select core.fn_revoke_membership($1)", [membershipId]));
}

export type StaffSettings = {
  canInvite: boolean;
  canManage: boolean;
  roles: { key: string; name: string }[];
  units: { id: string; name: string }[];
  invites: { id: string; email: string; roleName: string; unitNames: string[] | null; expiresAt: Date; mine: boolean }[];
  staff: { id: string; userId: string; name: string; roleName: string; unitName: string | null }[];
};

export async function loadStaffSettings(actor: UserActor): Promise<StaffSettings> {
  return withTx(actor, async (tx) => {
    const roles = (await tx.query<{ key: string; name: string }>("select * from core.fn_invitable_roles()")).rows;
    const { rows: access } = await tx.query<{ can_manage: boolean }>("select core.auth_has_permission('staff.manage') as can_manage");
    const canManage = access[0]?.can_manage ?? false;
    const canInvite = roles.length > 0;
    const units = canInvite
      ? (
          await tx.query<{ id: string; name: string }>(
            canManage
              ? "select id, name from core.business_units where status = 'active' order by name"
              : "select u.id, u.name from core.business_units u where u.status = 'active' and u.id in (select core.auth_units_with('staff.invite')) order by u.name",
          )
        ).rows
      : [];
    const invites = (
      await tx.query<{ id: string; email: string; role_name: string; unit_names: string[] | null; expires_at: Date; mine: boolean }>(
        `select i.id, i.email, r.name as role_name, i.invited_by = auth.uid() as mine,
                (select array_agg(u.name order by u.name) from core.business_units u where u.id = any (i.business_unit_ids)) as unit_names,
                i.expires_at
         from core.staff_invites i join core.roles r on r.id = i.role_id
         where i.accepted_at is null and i.revoked_at is null and i.expires_at > now()
         order by i.created_at desc limit 50`,
      )
    ).rows;
    const staff = canManage
      ? (
          await tx.query<{ id: string; user_id: string; full_name: string | null; role_name: string; unit_name: string | null }>(
            `select m.id, m.user_id, p.full_name, r.name as role_name, b.name as unit_name
             from core.staff_memberships m join core.profiles p on p.id = m.user_id
             join core.roles r on r.id = m.role_id left join core.business_units b on b.id = m.business_unit_id
             order by p.full_name nulls last, r.name limit 200`,
          )
        ).rows
      : [];
    return {
      canInvite,
      canManage,
      roles,
      units,
      invites: invites.map((i) => ({ id: i.id, email: i.email, roleName: i.role_name, unitNames: i.unit_names, expiresAt: i.expires_at, mine: i.mine })),
      staff: staff.map((s) => ({ id: s.id, userId: s.user_id, name: s.full_name ?? "Team member", roleName: s.role_name, unitName: s.unit_name })),
    };
  });
}
