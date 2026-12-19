-- COA-013: private coaching notes have a separate, assignment-bound access path.
create table ops.coaching_private_records (
  id uuid primary key default core.uuid_v7(),
  customer_id uuid not null references crm.customers(id),
  coach_id uuid not null references auth.users(id),
  body text not null check (char_length(body) between 1 and 5000),
  idempotency_key uuid not null unique,
  created_at timestamptz not null default now(),
  created_by uuid references auth.users(id)
);
create index coaching_private_customer_idx on ops.coaching_private_records (customer_id, created_at desc);
alter table ops.coaching_private_records enable row level security;
revoke all on ops.coaching_private_records from public, anon, authenticated;
grant select on ops.coaching_private_records to authenticated;
grant all on ops.coaching_private_records to service_role;
create policy coaching_private_assigned_read on ops.coaching_private_records for select to authenticated using (
  coach_id = auth.uid() and core.auth_has_permission('coaching.private_notes.read',
    (select id from core.business_units where slug = 'coaching')));

create or replace function ops.fn_save_coaching_private_record(p_customer uuid, p_coach uuid,
  p_body text, p_key uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_id uuid; v_unit uuid;
begin
  select id into v_unit from core.business_units where slug = 'coaching';
  perform core.require_permission('coaching.private_notes.write', v_unit);
  if p_customer is null or p_coach is null or p_key is null or char_length(trim(coalesce(p_body, ''))) not between 1 and 5000 then
    perform core.raise_error('VALIDATION_FAILED', 'Provide a client, assigned coach, note and request key.');
  end if;
  if not exists (select 1 from core.staff_memberships m join core.role_permissions rp on rp.role_id = m.role_id
    where m.user_id = p_coach and rp.permission_key = 'coaching.private_notes.read'
      and (m.business_unit_id is null or m.business_unit_id = v_unit)) then
    perform core.raise_error('VALIDATION_FAILED', 'Choose a coaching staff member.');
  end if;
  perform pg_advisory_xact_lock(hashtextextended('idem:coaching-note:' || p_key::text, 0));
  select id into v_id from ops.coaching_private_records where idempotency_key = p_key;
  if v_id is not null then
    if not exists (select 1 from ops.coaching_private_records where id = v_id and customer_id = p_customer
      and coach_id = p_coach and body = trim(p_body)) then
      perform core.raise_error('IDEMPOTENCY_CONFLICT', 'This request key belongs to another note.');
    end if;
    return v_id;
  end if;
  insert into ops.coaching_private_records(customer_id, coach_id, body, idempotency_key, created_by)
    values (p_customer, p_coach, trim(p_body), p_key, auth.uid()) returning id into v_id;
  return v_id;
end $$;
revoke execute on function ops.fn_save_coaching_private_record(uuid,uuid,text,uuid) from public;
grant execute on function ops.fn_save_coaching_private_record(uuid,uuid,text,uuid) to authenticated, service_role;
