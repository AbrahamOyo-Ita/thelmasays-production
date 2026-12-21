-- COA-003/004: calendar changes pass through permission checked functions.
create or replace function ops.fn_block_calendar(p_kind ops.reservation_kind, p_start timestamptz,
  p_end timestamptz, p_reason text, p_key uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_id uuid; v_resource uuid;
begin
  perform core.require_permission('calendar.manage', null);
  if p_kind not in ('travel','personal') or p_key is null or p_start <= now() or
     p_end <= p_start or p_end > p_start + interval '14 days' or
     length(trim(coalesce(p_reason,''))) not between 3 and 200 then
    perform core.raise_error('VALIDATION_FAILED','Choose a future block and add a reason.');
  end if;
  perform pg_advisory_xact_lock(hashtextextended('idem:calendar-block:' || p_key::text, 0));
  select id into v_id from ops.resource_reservations where idempotency_key=p_key;
  if v_id is not null then return v_id; end if;
  select id into v_resource from ops.resources where key='thelma' and active;
  perform pg_advisory_xact_lock(hashtextextended('calendar-resource:' || v_resource::text, 0));
  begin
    insert into ops.resource_reservations(resource_id,kind,status,starts_at,ends_at,protected_during,
      idempotency_key,created_by) values (v_resource,p_kind,'confirmed',p_start,p_end,
      tstzrange(p_start,p_end,'[)'),p_key,auth.uid()) returning id into v_id;
  exception when exclusion_violation then
    perform core.raise_error('BOOKING_SLOT_UNAVAILABLE','The block overlaps another reservation.');
  end;
  insert into ops.reservation_status_history(reservation_id,to_status,reason,actor_id)
    values(v_id,'confirmed',trim(p_reason),auth.uid());
  perform core.fn_emit_event('reservation.confirmed','reservation',v_id,null,
    jsonb_build_object('reservation_id',v_id,'kind',p_kind,'reason',trim(p_reason)));
  return v_id;
end $$;

create or replace function ops.fn_set_availability_rule(p_weekday integer,p_start time,p_end time,
  p_active boolean) returns uuid language plpgsql security definer set search_path = '' as $$
declare v_resource uuid; v_id uuid;
begin
  perform core.require_permission('calendar.manage',null);
  if p_weekday not between 0 and 6 or p_start is null or p_end <= p_start then
    perform core.raise_error('VALIDATION_FAILED','Choose a valid weekly window.');
  end if;
  select id into v_resource from ops.resources where key='thelma' and active;
  insert into ops.availability_rules(resource_id,weekday,local_start,local_end,active,created_by)
    values(v_resource,p_weekday,p_start,p_end,p_active,auth.uid())
    on conflict(resource_id,weekday,local_start,local_end) do update set active=excluded.active
    returning id into v_id;
  return v_id;
end $$;

create or replace function ops.fn_set_availability_exception(p_day date,p_closed boolean,
  p_start time,p_end time,p_reason text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_resource uuid; v_id uuid;
begin
  perform core.require_permission('calendar.manage',null);
  if p_day is null or p_day < (now() at time zone 'Africa/Lagos')::date or
    (not p_closed and (p_start is null or p_end <= p_start)) then
    perform core.raise_error('VALIDATION_FAILED','Choose a future date and valid hours.');
  end if;
  select id into v_resource from ops.resources where key='thelma' and active;
  insert into ops.availability_exceptions(resource_id,local_date,closed,local_start,local_end,reason,created_by)
    values(v_resource,p_day,p_closed,case when p_closed then null else p_start end,
      case when p_closed then null else p_end end,nullif(trim(p_reason),''),auth.uid())
    on conflict(resource_id,local_date) do update set closed=excluded.closed,
      local_start=excluded.local_start,local_end=excluded.local_end,reason=excluded.reason
    returning id into v_id;
  return v_id;
end $$;

revoke execute on function ops.fn_block_calendar(ops.reservation_kind,timestamptz,timestamptz,text,uuid),
  ops.fn_set_availability_rule(integer,time,time,boolean),
  ops.fn_set_availability_exception(date,boolean,time,time,text) from public;
grant execute on function ops.fn_block_calendar(ops.reservation_kind,timestamptz,timestamptz,text,uuid),
  ops.fn_set_availability_rule(integer,time,time,boolean),
  ops.fn_set_availability_exception(date,boolean,time,time,text) to authenticated;
