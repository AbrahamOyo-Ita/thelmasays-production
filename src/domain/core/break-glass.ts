import "server-only";
import type { UserActor } from "@/lib/auth/actor";
import { withTx } from "@/lib/db/server";

/** FND-AUTH-06: 1 hour of a business's manager permissions, with a reason, never sensitive keys. */

export type Grant = {
  id: string; userName: string; mine: boolean; unitId: string; unitName: string; reason: string;
  createdAt: Date; expiresAt: Date; endedAt: Date | null; active: boolean;
};
export type BreakGlassView = { canOpen: boolean; isOwner: boolean; units: { id: string; name: string }[]; grants: Grant[] };

export async function getBreakGlass(actor: UserActor): Promise<BreakGlassView> {
  return withTx(actor, async (tx) => {
    const flags = (await tx.query<{ can_open: boolean; is_owner: boolean }>(
      "select core.auth_has_permission('access.break_glass') as can_open, core.auth_has_permission('access.break_glass.alert') as is_owner",
    )).rows[0]!;
    // Businesses the person cannot already manage: the only ones emergency access is for.
    const units = flags.can_open
      ? (await tx.query<{ id: string; name: string }>(
          `select u.id, u.name from core.business_units u
           where not exists (select 1 from core.staff_memberships m where m.user_id = auth.uid() and (m.business_unit_id is null or m.business_unit_id = u.id)
                               and exists (select 1 from core.role_permissions rp join core.roles r on r.id = rp.role_id where rp.role_id = m.role_id and rp.permission_key = 'crm.enquiry.write'))
           order by u.name`,
        )).rows
      : [];
    const grants = (await tx.query<{
      id: string; user_name: string | null; mine: boolean; unit_id: string; unit_name: string; reason: string;
      created_at: Date; expires_at: Date; ended_at: Date | null; active: boolean;
    }>(
      `select g.id, p.full_name as user_name, g.user_id = auth.uid() as mine, g.business_unit_id as unit_id, u.name as unit_name, g.reason,
              g.created_at, g.expires_at, g.ended_at, (g.ended_at is null and g.expires_at > now()) as active
       from core.break_glass_grants g join core.business_units u on u.id = g.business_unit_id left join core.profiles p on p.id = g.user_id
       order by g.created_at desc limit 50`,
    )).rows;
    return {
      canOpen: flags.can_open,
      isOwner: flags.is_owner,
      units,
      grants: grants.map((g) => ({
        id: g.id, userName: g.user_name ?? "Team member", mine: g.mine, unitId: g.unit_id, unitName: g.unit_name, reason: g.reason,
        createdAt: g.created_at, expiresAt: g.expires_at, endedAt: g.ended_at, active: g.active,
      })),
    };
  });
}

export async function openBreakGlass(actor: UserActor, unitId: string, reason: string): Promise<string> {
  return withTx(actor, async (tx) => (await tx.query<{ id: string }>("select core.fn_break_glass($1, $2) as id", [unitId, reason])).rows[0]!.id);
}

export async function endBreakGlass(actor: UserActor, grantId: string): Promise<void> {
  await withTx(actor, (tx) => tx.query("select core.fn_end_break_glass($1)", [grantId]));
}
