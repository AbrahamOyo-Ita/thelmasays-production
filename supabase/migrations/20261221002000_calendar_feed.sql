-- COA-005: an owner can rotate a secret feed URL without exposing customer information.
create table ops.calendar_feed_secrets (
  id boolean primary key default true check(id),
  token_hash bytea not null,
  rotated_at timestamptz not null default now(),
  rotated_by uuid references auth.users(id)
);
alter table ops.calendar_feed_secrets enable row level security;
revoke all on ops.calendar_feed_secrets from public,anon,authenticated;
grant all on ops.calendar_feed_secrets to service_role;

create or replace function ops.fn_rotate_calendar_feed(p_hash bytea) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or not exists (select 1 from core.staff_memberships m
    join core.roles r on r.id=m.role_id where m.user_id=auth.uid() and r.key='owner') then
    perform core.raise_error('FORBIDDEN','Only an owner can rotate the calendar feed.');
  end if;
  if p_hash is null or length(p_hash) <> 32 then
    perform core.raise_error('VALIDATION_FAILED','Choose a valid feed token.');
  end if;
  insert into ops.calendar_feed_secrets(id,token_hash,rotated_by)
    values(true,p_hash,auth.uid()) on conflict(id) do update set
      token_hash=excluded.token_hash,rotated_at=now(),rotated_by=excluded.rotated_by;
end $$;

create or replace function ops.fn_public_calendar_feed(p_hash bytea)
returns table(id uuid,kind text,starts_at timestamptz,ends_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select r.id,r.kind::text,r.starts_at,r.ends_at from ops.resource_reservations r
  where exists(select 1 from ops.calendar_feed_secrets s where s.id and s.token_hash=p_hash)
    and r.status='confirmed' and r.starts_at >= now()-interval '1 day'
    and r.starts_at <= now()+interval '1 year'
  order by r.starts_at
$$;
revoke execute on function ops.fn_rotate_calendar_feed(bytea),ops.fn_public_calendar_feed(bytea) from public;
grant execute on function ops.fn_rotate_calendar_feed(bytea) to authenticated;
grant execute on function ops.fn_public_calendar_feed(bytea) to service_role;
