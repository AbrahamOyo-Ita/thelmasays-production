-- ENG-004: the Phase A quote transition reads unit-appropriate terms and keeps its snapshot rules.
create or replace function ops.fn_quote_transition(p_quote uuid,p_to ops.quote_status,p_reason text default null)
returns ops.quote_status language plpgsql security definer set search_path = '' as $$
declare q ops.quotes; s ops.cleaning_services; e crm.enquiries; settings ops.quote_terms_settings;
  v_total bigint; v_deposit bigint; v_previous uuid; v_mode ops.deposit_mode;
  v_percent integer; v_fixed bigint; v_days integer; v_slug text;
begin
  select * into q from ops.quotes where id=p_quote for update;
  if q.id is null then perform core.raise_error('NOT_FOUND','Quote not found.'); end if;
  perform core.require_permission('quote.write',q.business_unit_id);
  if not exists(select 1 from ops.quote_transitions where from_status=q.status and to_status=p_to) then
    perform core.raise_error('INVALID_TRANSITION','That quote move is not allowed.');
  end if;
  if p_to='sent' then
    select coalesce(sum(amount_kobo),0)::bigint into v_total from ops.quote_lines where quote_id=q.id;
    if v_total<=0 then perform core.raise_error('VALIDATION_FAILED','Add priced lines before sending the quote.'); end if;
    select * into e from crm.enquiries where id=q.enquiry_id;
    select slug into v_slug from core.business_units where id=q.business_unit_id;
    if v_slug='crystal-clean' then
      select * into s from ops.cleaning_services where business_unit_id=q.business_unit_id and service_key=e.service_key;
      if s.service_key is null then perform core.raise_error('NOT_FOUND','Service settings not found.'); end if;
      v_mode:=s.deposit_mode; v_percent:=s.deposit_percent; v_fixed:=s.deposit_fixed_kobo; v_days:=s.quote_valid_days;
    else
      select * into settings from ops.quote_terms_settings where business_unit_id=q.business_unit_id;
      if settings.business_unit_id is null then
        perform core.raise_error('VALIDATION_FAILED','Set this business quotation and deposit terms before sending.');
      end if;
      if v_slug in ('compere','speaking') and not exists(select 1 from ops.quote_lines
        where quote_id=q.id and kind='service') then
        perform core.raise_error('VALIDATION_FAILED','Add an event fee line before sending.');
      end if;
      v_mode:=settings.deposit_mode; v_percent:=settings.deposit_percent;
      v_fixed:=settings.deposit_fixed_kobo; v_days:=settings.quote_valid_days;
    end if;
    v_deposit:=case v_mode when 'none' then 0 when 'fixed' then v_fixed
      else (v_total*v_percent+99)/100 end;
    if v_deposit>v_total then perform core.raise_error('VALIDATION_FAILED','Fixed deposit exceeds the quote.'); end if;
    update ops.quotes set total_kobo=v_total,deposit_kobo=v_deposit,
      expires_at=now()+make_interval(days=>v_days),sent_at=now() where id=q.id;
    for v_previous in select id from ops.quotes where enquiry_id=q.enquiry_id and id<>q.id
      and status in ('sent','viewed') loop
      perform ops.fn_quote_transition(v_previous,'superseded');
    end loop;
    if (select status from ops.bookings where id=q.booking_id)='submitted' then
      perform ops.fn_booking_transition(q.booking_id,'under_review');
    end if;
    if (select status from ops.bookings where id=q.booking_id)='under_review' then
      perform ops.fn_booking_transition(q.booking_id,'quoted');
    end if;
    update ops.bookings set quote_id=q.id where id=q.booking_id;
  elsif p_to='accepted' then
    if q.expires_at<=now() then perform core.raise_error('QUOTE_EXPIRED','This quote has expired. Ask for a new one.'); end if;
    if exists(select 1 from ops.quotes where enquiry_id=q.enquiry_id and version>q.version
      and status in ('sent','viewed','accepted')) then
      perform core.raise_error('INVALID_TRANSITION','A newer quote is available.');
    end if;
    if not exists(select 1 from ops.bookings where id=q.booking_id and order_id is not null) then
      perform core.raise_error('INVALID_TRANSITION','Accept this quote through the private link.');
    end if;
    update ops.quotes set accepted_at=now() where id=q.id;
    perform ops.fn_booking_transition(q.booking_id,'awaiting_payment');
    perform ops.fn_try_confirm_booking(q.booking_id);
  end if;
  update ops.quotes set status=p_to where id=q.id;
  insert into ops.quote_status_history(quote_id,from_status,to_status,actor_id,reason)
    values(q.id,q.status,p_to,auth.uid(),nullif(trim(p_reason),''));
  perform core.fn_emit_event('quote.'||p_to::text,'quote',q.id,q.business_unit_id,
    jsonb_build_object('enquiry_id',q.enquiry_id,'booking_id',q.booking_id,'version',q.version));
  return p_to;
end $$;
