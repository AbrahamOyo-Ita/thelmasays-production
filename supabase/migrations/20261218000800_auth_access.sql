-- Staff access summary for the admin gate (FND-ID-05) and the public invite preview (FND-ID-04).

-- Who am I, and must I use two-step verification? MFA is required for the owner and for anyone holding a
-- sensitive key (finance, private records, candidates) or staff/role management keys.
create or replace function core.fn_my_access() returns table (is_staff boolean, needs_mfa boolean, full_name text)
language sql stable security definer set search_path = '' as $$
  select
    exists (select 1 from core.staff_memberships m where m.user_id = auth.uid()),
    exists (
      select 1 from core.staff_memberships m
      join core.roles r on r.id = m.role_id
      left join core.role_permissions rp on rp.role_id = r.id
      left join core.permissions p on p.key = rp.permission_key
      where m.user_id = auth.uid()
        and (r.key = 'owner' or p.sensitive or p.key like 'staff.%' or p.key like 'roles.%')
    ),
    (select pr.full_name from core.profiles pr where pr.id = auth.uid())
  where auth.uid() is not null
$$;
revoke execute on function core.fn_my_access() from public;
grant execute on function core.fn_my_access() to authenticated;

-- What an invitation link offers, before sign-up. Only someone holding the emailed token can call it usefully.
create or replace function core.fn_invite_preview(p_token_hash bytea)
returns table (email text, role_name text, unit_names text[], state text, expires_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select i.email, r.name,
         case when i.business_unit_ids is null then null
              else (select array_agg(u.name order by u.name) from core.business_units u where u.id = any (i.business_unit_ids)) end,
         case when i.revoked_at is not null then 'revoked'
              when i.accepted_at is not null then 'used'
              when i.expires_at < now() then 'expired'
              else 'valid' end,
         i.expires_at
  from core.staff_invites i join core.roles r on r.id = i.role_id
  where i.token_hash = p_token_hash
$$;
revoke execute on function core.fn_invite_preview(bytea) from public;
grant execute on function core.fn_invite_preview(bytea) to anon, authenticated, service_role;
