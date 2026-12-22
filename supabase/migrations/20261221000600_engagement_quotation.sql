-- ENG-004/005: adapt the Phase A quotation and booking engine to engagements.
create table ops.quote_terms_settings (
  business_unit_id uuid primary key references core.business_units(id),
  deposit_mode ops.deposit_mode not null,
  deposit_percent integer not null default 0 check (deposit_percent between 0 and 100),
  deposit_fixed_kobo bigint check (deposit_fixed_kobo is null or deposit_fixed_kobo >= 0),
  quote_valid_days integer not null check (quote_valid_days between 1 and 90),
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id),
  check (deposit_mode <> 'fixed' or deposit_fixed_kobo is not null)
);
create trigger quote_terms_settings_updated before update on ops.quote_terms_settings
  for each row execute function core.tg_set_updated_at();
alter table ops.quote_terms_settings enable row level security;
revoke all on ops.quote_terms_settings from public,anon,authenticated;
grant select on ops.quote_terms_settings to authenticated;
grant all on ops.quote_terms_settings to service_role;
create policy quote_terms_staff_read on ops.quote_terms_settings for select to authenticated using (
  core.auth_has_permission('quote.write',business_unit_id));

create or replace function ops.fn_save_quote_terms_settings(p_unit uuid,p_mode ops.deposit_mode,
  p_percent integer,p_fixed_kobo bigint,p_valid_days integer) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform core.require_permission('quote.write',p_unit);
  if (select slug from core.business_units where id=p_unit) not in ('compere','speaking','productions')
    or p_percent not between 0 and 100 or p_valid_days not between 1 and 90
    or (p_mode='fixed' and (p_fixed_kobo is null or p_fixed_kobo<0)) then
    perform core.raise_error('VALIDATION_FAILED','Check the quotation terms.');
  end if;
  insert into ops.quote_terms_settings(business_unit_id,deposit_mode,deposit_percent,
    deposit_fixed_kobo,quote_valid_days,updated_by)
  values(p_unit,p_mode,p_percent,p_fixed_kobo,p_valid_days,auth.uid())
  on conflict(business_unit_id) do update set deposit_mode=excluded.deposit_mode,
    deposit_percent=excluded.deposit_percent,deposit_fixed_kobo=excluded.deposit_fixed_kobo,
    quote_valid_days=excluded.quote_valid_days,updated_by=auth.uid();
  perform audit.fn_log('quote.terms_saved','business_unit',p_unit,p_unit,
    jsonb_build_object('deposit_mode',p_mode,'quote_valid_days',p_valid_days));
end $$;

-- Keep the same booking table and creation function used by Crystal Clean.
create or replace function ops.fn_create_booking(p_enquiry uuid,p_idempotency_key uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare e crm.enquiries; v_id uuid; v_area text; v_slug text; v_hold ops.resource_reservations;
begin
  if p_idempotency_key is null then perform core.raise_error('VALIDATION_FAILED','An idempotency key is required.'); end if;
  perform pg_advisory_xact_lock(hashtextextended('idem:booking:' || p_idempotency_key::text,0));
  select id into v_id from ops.bookings where idempotency_key=p_idempotency_key;
  if v_id is not null then
    if not exists(select 1 from ops.bookings where id=v_id and enquiry_id=p_enquiry) then
      perform core.raise_error('IDEMPOTENCY_CONFLICT','This key belongs to another booking.');
    end if;
    return v_id;
  end if;
  select * into e from crm.enquiries where id=p_enquiry for update;
  if e.id is null then perform core.raise_error('NOT_FOUND','Enquiry not found.'); end if;
  perform core.require_permission('booking.write',e.business_unit_id);
  select id into v_id from ops.bookings where enquiry_id=e.id;
  if v_id is not null then return v_id; end if;
  select slug into v_slug from core.business_units where id=e.business_unit_id;
  if v_slug='crystal-clean' then
    v_area := nullif(e.details->>'area','');
    insert into ops.bookings(reference,kind,enquiry_id,business_unit_id,customer_id,out_of_area,idempotency_key,created_by)
    values(e.reference,'cleaning',e.id,e.business_unit_id,e.customer_id,
      v_area is not null and not exists(select 1 from ops.service_areas a where a.business_unit_id=e.business_unit_id
        and a.active and lower(a.area)=lower(v_area)),p_idempotency_key,auth.uid()) returning id into v_id;
  elsif v_slug in ('compere','speaking') then
    select * into v_hold from ops.resource_reservations where enquiry_id=e.id and kind::text=v_slug
      and status='held' and expires_at>now() for update;
    if v_hold.id is null then perform core.raise_error('RESERVATION_EXPIRED','Place an active engagement hold before quoting.'); end if;
    insert into ops.bookings(reference,kind,enquiry_id,business_unit_id,customer_id,
      scheduled_start_at,scheduled_end_at,idempotency_key,created_by)
    values(e.reference,'engagement',e.id,e.business_unit_id,e.customer_id,
      v_hold.starts_at,v_hold.ends_at,p_idempotency_key,auth.uid()) returning id into v_id;
    update ops.resource_reservations set booking_id=v_id where id=v_hold.id;
  else
    perform core.raise_error('VALIDATION_FAILED','This booking source is not available yet.');
  end if;
  insert into ops.booking_status_history(booking_id,to_status,actor_id) values(v_id,'submitted',auth.uid());
  perform core.fn_emit_event('booking.submitted','booking',v_id,e.business_unit_id,
    jsonb_build_object('reference',e.reference,'enquiry_id',e.id));
  return v_id;
end $$;

revoke execute on function ops.fn_save_quote_terms_settings(uuid,ops.deposit_mode,integer,bigint,integer) from public;
grant execute on function ops.fn_save_quote_terms_settings(uuid,ops.deposit_mode,integer,bigint,integer)
  to authenticated,service_role;
