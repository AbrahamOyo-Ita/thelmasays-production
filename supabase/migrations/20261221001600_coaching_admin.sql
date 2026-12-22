-- COA-006/009/010: staff configuration and session delivery use permission checked transitions.
create or replace function ops.fn_save_coaching_session_type(p_data jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_id uuid; v_unit uuid; v_key text; v_fee bigint;
begin
  select id into v_unit from core.business_units where slug='coaching';
  perform core.require_permission('calendar.manage',v_unit);
  v_key := trim(p_data->>'key');
  if v_key !~ '^[a-z0-9_-]{2,80}$' then
    perform core.raise_error('VALIDATION_FAILED','Choose a short lowercase key.');
  end if;
  v_fee := nullif(p_data->>'fee_kobo','')::bigint;
  if coalesce((p_data->>'fee_approved')::boolean,false) and v_fee is null then
    perform core.raise_error('VALIDATION_FAILED','Set a fee before approving it.');
  end if;
  insert into ops.coaching_session_types(key,name,description,duration_minutes,mode,fee_kobo,
    fee_approved,minimum_notice_minutes,buffer_before_minutes,buffer_after_minutes,hold_minutes,
    prep_notes,cancellation_policy,reschedule_cutoff_hours,enquiry_only,active,created_by)
  values(v_key,trim(p_data->>'name'),coalesce(p_data->>'description',''),
    (p_data->>'duration_minutes')::integer,(p_data->>'mode')::ops.coaching_delivery_mode,v_fee,
    coalesce((p_data->>'fee_approved')::boolean,false),
    coalesce((p_data->>'minimum_notice_minutes')::integer,1440),
    coalesce((p_data->>'buffer_before_minutes')::integer,0),
    coalesce((p_data->>'buffer_after_minutes')::integer,0),
    coalesce((p_data->>'hold_minutes')::integer,15),
    coalesce(p_data->>'prep_notes',''),coalesce(p_data->>'cancellation_policy',''),
    coalesce((p_data->>'reschedule_cutoff_hours')::integer,24),
    coalesce((p_data->>'enquiry_only')::boolean,false),coalesce((p_data->>'active')::boolean,true),auth.uid())
  on conflict(key) do update set name=excluded.name,description=excluded.description,
    duration_minutes=excluded.duration_minutes,mode=excluded.mode,fee_kobo=excluded.fee_kobo,
    fee_approved=excluded.fee_approved,minimum_notice_minutes=excluded.minimum_notice_minutes,
    buffer_before_minutes=excluded.buffer_before_minutes,buffer_after_minutes=excluded.buffer_after_minutes,
    hold_minutes=excluded.hold_minutes,prep_notes=excluded.prep_notes,
    cancellation_policy=excluded.cancellation_policy,reschedule_cutoff_hours=excluded.reschedule_cutoff_hours,
    enquiry_only=excluded.enquiry_only,active=excluded.active returning id into v_id;
  perform core.fn_emit_event('coaching.session_type.saved','session_type',v_id,v_unit,
    jsonb_build_object('session_type_id',v_id,'fee_approved',coalesce((p_data->>'fee_approved')::boolean,false)));
  return v_id;
end $$;

create or replace function ops.fn_set_coaching_meeting_link(p_booking uuid,p_link text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_unit uuid; v_mode ops.coaching_delivery_mode;
begin
  select b.business_unit_id,t.mode into v_unit,v_mode from ops.bookings b
    join ops.coaching_booking_details d on d.booking_id=b.id
    join ops.coaching_session_types t on t.id=d.session_type_id where b.id=p_booking;
  if v_unit is null then perform core.raise_error('NOT_FOUND','Coaching booking not found.'); end if;
  perform core.require_permission('booking.write',v_unit);
  if v_mode <> 'virtual' or length(trim(coalesce(p_link,''))) > 500 or p_link !~ '^https://' then
    perform core.raise_error('VALIDATION_FAILED','Enter a secure meeting link for a virtual session.');
  end if;
  update ops.coaching_booking_details set meeting_link=trim(p_link) where booking_id=p_booking;
  perform core.fn_emit_event('coaching.meeting_link.updated','booking',p_booking,v_unit,
    jsonb_build_object('booking_id',p_booking));
end $$;

revoke execute on function ops.fn_save_coaching_session_type(jsonb),ops.fn_set_coaching_meeting_link(uuid,text) from public;
grant execute on function ops.fn_save_coaching_session_type(jsonb),ops.fn_set_coaching_meeting_link(uuid,text) to authenticated;
