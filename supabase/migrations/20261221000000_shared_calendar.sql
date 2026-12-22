-- COA-001..004: one resource, explicit reservation state and database-enforced capacity.
create type ops.reservation_status as enum ('held','confirmed','expired','resolution','released');
create type ops.reservation_kind as enum ('coaching','compere','speaking','travel','personal');

create table ops.resources (
  id uuid primary key default core.uuid_v7(),
  key text not null unique,
  name text not null,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references auth.users(id)
);
insert into ops.resources (key, name) values ('thelma', 'Thelma');
create trigger resources_updated before update on ops.resources for each row execute function core.tg_set_updated_at();

create table ops.resource_reservations (
  id uuid primary key default core.uuid_v7(),
  resource_id uuid not null references ops.resources(id),
  business_unit_id uuid references core.business_units(id),
  kind ops.reservation_kind not null,
  booking_id uuid references ops.bookings(id),
  enquiry_id uuid references crm.enquiries(id),
  status ops.reservation_status not null default 'held',
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  buffer_before_minutes integer not null default 0 check (buffer_before_minutes between 0 and 1440),
  buffer_after_minutes integer not null default 0 check (buffer_after_minutes between 0 and 1440),
  protected_during tstzrange not null,
  expires_at timestamptz,
  idempotency_key uuid unique,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references auth.users(id),
  check (ends_at > starts_at),
  check (ends_at <= starts_at + interval '14 days'),
  check (status <> 'held' or expires_at is not null),
  constraint resource_no_active_overlap exclude using gist
    (resource_id with =, protected_during with &&) where (status in ('held','confirmed'))
);
create index reservation_start_idx on ops.resource_reservations (resource_id, starts_at);
create or replace function ops.tg_set_protected_during() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.protected_during := tstzrange(
    new.starts_at - new.buffer_before_minutes * interval '1 minute',
    new.ends_at + new.buffer_after_minutes * interval '1 minute', '[)');
  return new;
end $$;
create trigger reservation_protected_during before insert or update of starts_at, ends_at, buffer_before_minutes, buffer_after_minutes
  on ops.resource_reservations for each row execute function ops.tg_set_protected_during();
create trigger reservations_updated before update on ops.resource_reservations for each row execute function core.tg_set_updated_at();

create table ops.reservation_transitions (
  from_status ops.reservation_status not null,
  to_status ops.reservation_status not null,
  primary key (from_status, to_status)
);
insert into ops.reservation_transitions values
  ('held','confirmed'),('held','expired'),('held','released'),
  ('expired','resolution'),('resolution','confirmed'),('resolution','released'),
  ('confirmed','released');
create table ops.reservation_status_history (
  id uuid primary key default core.uuid_v7(),
  reservation_id uuid not null references ops.resource_reservations(id),
  from_status ops.reservation_status,
  to_status ops.reservation_status not null,
  reason text,
  actor_id uuid,
  created_at timestamptz not null default now()
);

create table ops.availability_rules (
  id uuid primary key default core.uuid_v7(),
  resource_id uuid not null references ops.resources(id),
  weekday integer not null check (weekday between 0 and 6),
  local_start time not null,
  local_end time not null,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references auth.users(id),
  check (local_end > local_start),
  unique (resource_id, weekday, local_start, local_end)
);
create trigger availability_rules_updated before update on ops.availability_rules for each row execute function core.tg_set_updated_at();
create table ops.availability_exceptions (
  id uuid primary key default core.uuid_v7(),
  resource_id uuid not null references ops.resources(id),
  local_date date not null,
  closed boolean not null default true,
  local_start time,
  local_end time,
  reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references auth.users(id),
  unique (resource_id, local_date),
  check (closed or (local_start is not null and local_end > local_start))
);
create trigger availability_exceptions_updated before update on ops.availability_exceptions for each row execute function core.tg_set_updated_at();

alter table ops.resources enable row level security;
alter table ops.resource_reservations enable row level security;
alter table ops.reservation_transitions enable row level security;
alter table ops.reservation_status_history enable row level security;
alter table ops.availability_rules enable row level security;
alter table ops.availability_exceptions enable row level security;
revoke all on ops.resources, ops.resource_reservations, ops.reservation_transitions,
  ops.reservation_status_history, ops.availability_rules, ops.availability_exceptions from public, anon, authenticated;
grant select on ops.resources, ops.resource_reservations, ops.reservation_transitions,
  ops.reservation_status_history, ops.availability_rules, ops.availability_exceptions to authenticated;
grant all on ops.resources, ops.resource_reservations, ops.reservation_transitions,
  ops.reservation_status_history, ops.availability_rules, ops.availability_exceptions to service_role;
create policy resource_staff_read on ops.resources for select to authenticated using (core.auth_is_staff());
create policy reservation_staff_read on ops.resource_reservations for select to authenticated using (
  core.auth_has_permission('calendar.manage', business_unit_id) or
  core.auth_has_permission('booking.read', business_unit_id));
create policy reservation_transition_staff_read on ops.reservation_transitions for select to authenticated using (core.auth_is_staff());
create policy reservation_history_staff_read on ops.reservation_status_history for select to authenticated using (
  exists (select 1 from ops.resource_reservations r where r.id = reservation_id and
    (core.auth_has_permission('calendar.manage', r.business_unit_id) or
     core.auth_has_permission('booking.read', r.business_unit_id))));
create policy availability_rule_staff_read on ops.availability_rules for select to authenticated using (
  core.auth_has_permission('calendar.manage', null));
create policy availability_exception_staff_read on ops.availability_exceptions for select to authenticated using (
  core.auth_has_permission('calendar.manage', null));

create or replace function ops.fn_reservation_transition(p_reservation uuid, p_to ops.reservation_status,
  p_reason text default null) returns ops.reservation_status
language plpgsql security definer set search_path = '' as $$
declare r ops.resource_reservations;
begin
  select * into r from ops.resource_reservations where id = p_reservation for update;
  if r.id is null then perform core.raise_error('NOT_FOUND', 'Reservation not found.'); end if;
  perform core.require_permission('calendar.manage', r.business_unit_id);
  if not exists (select 1 from ops.reservation_transitions where from_status = r.status and to_status = p_to) then
    perform core.raise_error('INVALID_TRANSITION', 'That reservation move is not allowed.');
  end if;
  if p_to = 'confirmed' and r.status = 'held' and r.expires_at <= now() then
    perform core.raise_error('RESERVATION_EXPIRED', 'That hold expired. Choose another time.');
  end if;
  if p_to = 'confirmed' and r.status = 'resolution' and nullif(trim(p_reason), '') is null then
    perform core.raise_error('VALIDATION_FAILED', 'Add a resolution note.');
  end if;
  if p_to = 'released' and nullif(trim(p_reason), '') is null then
    perform core.raise_error('VALIDATION_FAILED', 'Add a release reason.');
  end if;
  begin
    update ops.resource_reservations set status = p_to where id = r.id;
  exception when exclusion_violation then
    perform core.raise_error('BOOKING_SLOT_UNAVAILABLE', 'That time was just taken. Choose another open time.');
  end;
  insert into ops.reservation_status_history (reservation_id, from_status, to_status, reason, actor_id)
  values (r.id, r.status, p_to, nullif(trim(p_reason), ''), auth.uid());
  perform core.fn_emit_event('reservation.' || p_to::text, 'reservation', r.id, r.business_unit_id,
    jsonb_build_object('reservation_id', r.id, 'booking_id', r.booking_id, 'enquiry_id', r.enquiry_id));
  return p_to;
end $$;

create or replace function ops.fn_hold_reservation(p_resource uuid, p_unit uuid, p_kind ops.reservation_kind,
  p_start timestamptz, p_end timestamptz, p_before integer, p_after integer, p_ttl integer, p_key uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  if p_key is null then perform core.raise_error('VALIDATION_FAILED', 'A request key is required.'); end if;
  perform pg_advisory_xact_lock(hashtextextended('idem:reservation:' || p_key::text, 0));
  select id into v_id from ops.resource_reservations where idempotency_key = p_key;
  if v_id is not null then
    if not exists (select 1 from ops.resource_reservations where id = v_id and resource_id = p_resource
      and business_unit_id is not distinct from p_unit and kind = p_kind and starts_at = p_start and ends_at = p_end) then
      perform core.raise_error('IDEMPOTENCY_CONFLICT', 'That request key belongs to another time.');
    end if;
    return v_id;
  end if;
  if not exists (select 1 from ops.resources where id = p_resource and active) then
    perform core.raise_error('NOT_FOUND', 'Calendar resource not found.');
  end if;
  perform core.require_permission('calendar.manage', p_unit);
  -- One shared resource: serialise competing inserts before the exclusion check to avoid a GIST deadlock.
  perform pg_advisory_xact_lock(hashtextextended('calendar-resource:' || p_resource::text, 0));
  if p_start is null or p_end is null or p_start < now() or p_end <= p_start or p_before not between 0 and 1440
    or p_after not between 0 and 1440 or p_ttl not between 1 and 4320 then
    perform core.raise_error('VALIDATION_FAILED', 'Choose a future time and valid hold length.');
  end if;
  if p_kind = 'coaching' and p_ttl > 60 then perform core.raise_error('VALIDATION_FAILED', 'Coaching holds may last at most one hour.'); end if;
  if p_kind in ('compere','speaking') and p_ttl > 4320 then perform core.raise_error('VALIDATION_FAILED', 'Engagement holds may last at most 72 hours.'); end if;
  if p_kind = 'coaching' then
    if (select slug from core.business_units where id = p_unit) <> 'coaching' then
      perform core.raise_error('VALIDATION_FAILED', 'Choose the coaching business unit.');
    end if;
    if ((p_start - make_interval(mins => p_before)) at time zone 'Africa/Lagos')::date <>
       ((p_end + make_interval(mins => p_after)) at time zone 'Africa/Lagos')::date then
      perform core.raise_error('BOOKING_SLOT_UNAVAILABLE', 'Choose a time within one available day.');
    end if;
    if not exists (
      select 1 from ops.availability_exceptions x where x.resource_id = p_resource
        and x.local_date = (p_start at time zone 'Africa/Lagos')::date
        and not x.closed
        and ((p_start - make_interval(mins => p_before)) at time zone 'Africa/Lagos')::time >= x.local_start
        and ((p_end + make_interval(mins => p_after)) at time zone 'Africa/Lagos')::time <= x.local_end
    ) and not exists (
      select 1 from ops.availability_rules a where a.resource_id = p_resource and a.active
        and a.weekday = extract(dow from p_start at time zone 'Africa/Lagos')::int
        and ((p_start - make_interval(mins => p_before)) at time zone 'Africa/Lagos')::time >= a.local_start
        and ((p_end + make_interval(mins => p_after)) at time zone 'Africa/Lagos')::time <= a.local_end
        and not exists (select 1 from ops.availability_exceptions x where x.resource_id = p_resource
          and x.local_date = (p_start at time zone 'Africa/Lagos')::date)
    ) then
      perform core.raise_error('BOOKING_SLOT_UNAVAILABLE', 'Choose a time inside an available window.');
    end if;
  end if;
  begin
    insert into ops.resource_reservations (resource_id, business_unit_id, kind, starts_at, ends_at,
      buffer_before_minutes, buffer_after_minutes, expires_at, idempotency_key, created_by)
    values (p_resource, p_unit, p_kind, p_start, p_end, p_before, p_after,
      now() + make_interval(mins => p_ttl), p_key, auth.uid()) returning id into v_id;
  exception when exclusion_violation then
    perform core.raise_error('BOOKING_SLOT_UNAVAILABLE', 'That time was just taken. Here are the nearest open times.');
  end;
  insert into ops.reservation_status_history (reservation_id, to_status, actor_id)
  values (v_id, 'held', auth.uid());
  perform core.fn_emit_event('reservation.held', 'reservation', v_id, p_unit,
    jsonb_build_object('reservation_id', v_id));
  return v_id;
end $$;

create or replace function ops.fn_expire_due_reservations(p_limit integer default 100) returns integer
language plpgsql security definer set search_path = '' as $$
declare r record; v_count integer := 0;
begin
  if current_user <> 'service_role' and session_user <> 'postgres' then
    perform core.raise_error('FORBIDDEN', 'Only the calendar worker can expire holds.');
  end if;
  if p_limit not between 1 and 500 then perform core.raise_error('VALIDATION_FAILED', 'Choose a valid batch size.'); end if;
  for r in select id from ops.resource_reservations where status = 'held' and expires_at <= now()
    order by expires_at for update skip locked limit p_limit loop
    perform ops.fn_reservation_transition(r.id, 'expired', 'Hold timer elapsed');
    v_count := v_count + 1;
  end loop;
  return v_count;
end $$;

create or replace function ops.fn_nearest_open_slots(p_resource uuid, p_after timestamptz, p_unit uuid,
  p_duration integer, p_limit integer, p_before_buffer integer default 0,
  p_after_buffer integer default 0, p_notice_minutes integer default 0) returns table (slot_start timestamptz)
language sql stable security definer set search_path = '' as $$
  with candidates as (
    select gs as slot_start, gs + make_interval(mins => p_duration) as slot_end,
      (gs at time zone 'Africa/Lagos')::date as local_day,
      (gs at time zone 'Africa/Lagos')::time as local_time
    from generate_series(p_after + interval '30 minutes', p_after + interval '14 days', interval '30 minutes') gs
  )
  select c.slot_start from candidates c
  left join ops.availability_exceptions x on x.resource_id = p_resource and x.local_date = c.local_day
  where p_duration between 15 and 480 and p_limit between 1 and 20
    and p_before_buffer between 0 and 1440 and p_after_buffer between 0 and 1440
    and p_notice_minutes between 0 and 43200
    and c.slot_start >= now() + make_interval(mins => p_notice_minutes)
    and ((x.id is null and exists (select 1 from ops.availability_rules a where a.resource_id = p_resource
      and a.active and a.weekday = extract(dow from c.local_day)::int and
      ((c.slot_start - make_interval(mins => p_before_buffer)) at time zone 'Africa/Lagos')::time >= a.local_start
      and ((c.slot_end + make_interval(mins => p_after_buffer)) at time zone 'Africa/Lagos')::time <= a.local_end))
      or (x.id is not null and not x.closed and
        ((c.slot_start - make_interval(mins => p_before_buffer)) at time zone 'Africa/Lagos')::time >= x.local_start and
        ((c.slot_end + make_interval(mins => p_after_buffer)) at time zone 'Africa/Lagos')::time <= x.local_end))
    and not exists (select 1 from ops.resource_reservations r where r.resource_id = p_resource
      and r.status in ('held','confirmed') and r.protected_during && tstzrange(
        c.slot_start - make_interval(mins => p_before_buffer),
        c.slot_end + make_interval(mins => p_after_buffer), '[)'))
  order by c.slot_start limit p_limit
$$;

revoke execute on function ops.fn_reservation_transition(uuid,ops.reservation_status,text),
  ops.fn_hold_reservation(uuid,uuid,ops.reservation_kind,timestamptz,timestamptz,integer,integer,integer,uuid),
  ops.fn_expire_due_reservations(integer),
  ops.fn_nearest_open_slots(uuid,timestamptz,uuid,integer,integer,integer,integer,integer) from public;
grant execute on function ops.fn_reservation_transition(uuid,ops.reservation_status,text),
  ops.fn_hold_reservation(uuid,uuid,ops.reservation_kind,timestamptz,timestamptz,integer,integer,integer,uuid)
  to authenticated, service_role;
grant execute on function ops.fn_nearest_open_slots(uuid,timestamptz,uuid,integer,integer,integer,integer,integer) to service_role;
grant execute on function ops.fn_expire_due_reservations(integer) to service_role;
