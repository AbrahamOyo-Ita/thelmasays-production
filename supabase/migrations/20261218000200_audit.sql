-- FND-AUD-01..03: append-only audit log. Rows are written only through audit.fn_log.

create table audit.log (
  id uuid primary key default core.uuid_v7(),
  occurred_at timestamptz not null default now(),
  actor_type text not null check (actor_type in ('user', 'system', 'guest', 'provider')),
  actor_id uuid,
  action text not null check (action ~ '^[a-z_]+(\.[a-z_]+)+$'),
  business_unit_id uuid,
  target_type text,
  target_id uuid,
  metadata jsonb not null default '{}',
  request_id text
);
create index audit_log_occurred_idx on audit.log (occurred_at desc);
create index audit_log_actor_idx on audit.log (actor_id, occurred_at desc);
create index audit_log_unit_idx on audit.log (business_unit_id, occurred_at desc);
create index audit_log_action_idx on audit.log (action, occurred_at desc);

alter table audit.log enable row level security;
alter table audit.log force row level security;

-- FND-AUD-02: no role can change history, including service_role and the table owner.
create or replace function audit.tg_append_only() returns trigger
language plpgsql set search_path = '' as $$
begin
  raise exception using message = 'AUDIT_APPEND_ONLY', errcode = '42501';
end $$;
create trigger audit_log_no_update before update or delete on audit.log for each row execute function audit.tg_append_only();
create trigger audit_log_no_truncate before truncate on audit.log for each statement execute function audit.tg_append_only();

revoke all on audit.log from public, anon, authenticated, service_role;
grant select on audit.log to authenticated, service_role;

create or replace function audit.fn_log(
  p_action text,
  p_target_type text default null,
  p_target_id uuid default null,
  p_unit uuid default null,
  p_metadata jsonb default '{}',
  p_actor_type text default null
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
  v_actor uuid := auth.uid();
begin
  insert into audit.log (actor_type, actor_id, action, business_unit_id, target_type, target_id, metadata, request_id)
  values (coalesce(p_actor_type, case when v_actor is null then 'system' else 'user' end), v_actor, p_action, p_unit,
          p_target_type, p_target_id, coalesce(p_metadata, '{}'), core.request_id())
  returning id into v_id;
  return v_id;
end $$;
grant execute on function audit.fn_log(text, text, uuid, uuid, jsonb, text) to authenticated, service_role;
