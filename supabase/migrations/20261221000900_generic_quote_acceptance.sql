-- ENG-005: guest acceptance remains one Phase A path; invoice description follows the actual business.
create or replace function core.fn_accept_guest_quote(p_reference text,p_token_hash bytea,p_idempotency_key uuid)
returns table(booking_id uuid,order_id uuid,deposit_invoice_id uuid)
language plpgsql security definer set search_path = '' as $$
declare e crm.enquiries; q ops.quotes; b ops.bookings; v_order uuid;
  v_deposit_invoice uuid; v_existing uuid; v_description text;
begin
  if p_idempotency_key is null then perform core.raise_error('VALIDATION_FAILED','An idempotency key is required.'); end if;
  select * into e from crm.enquiries where reference=upper(p_reference);
  if e.id is null or not exists(select 1 from core.guest_tokens t where t.record_type='enquiry'
    and t.record_id=e.id and t.token_hash=p_token_hash and t.revoked_at is null and t.expires_at>now()) then
    perform core.raise_error('NOT_FOUND','Quote link not found.');
  end if;
  perform pg_advisory_xact_lock(hashtextextended('idem:accept:'||e.id::text,0));
  select * into q from ops.quotes where enquiry_id=e.id order by version desc limit 1 for update;
  if q.id is null then perform core.raise_error('NOT_FOUND','No quote has been sent yet.'); end if;
  select * into b from ops.bookings where id=q.booking_id for update;
  if q.status='accepted' and b.order_id is not null then
    return query select b.id,b.order_id,b.deposit_invoice_id;
    return;
  end if;
  if q.status not in ('sent','viewed') then perform core.raise_error('INVALID_TRANSITION','This quote cannot be accepted.'); end if;
  if q.expires_at<=now() then perform core.raise_error('QUOTE_EXPIRED','This quote has expired. Ask for a new one.'); end if;
  select id into v_existing from ops.quotes where accepted_key=p_idempotency_key;
  if v_existing is not null and v_existing<>q.id then
    perform core.raise_error('IDEMPOTENCY_CONFLICT','This key belongs to another quote.');
  end if;
  select case when slug='crystal-clean' then 'Crystal Clean '||e.service_key
    else name||' '||coalesce(nullif(e.details->>'eventName',''),'engagement') end
    into v_description from core.business_units where id=q.business_unit_id;
  v_order:=fin.fn_create_order(q.business_unit_id,q.customer_id,v_description,'booking',b.id);
  if q.deposit_kobo>0 then
    v_deposit_invoice:=fin.fn_issue_invoice(v_order,'deposit',q.deposit_kobo,q.expires_at);
  end if;
  if q.total_kobo-q.deposit_kobo>0 and b.kind::text<>'production' then
    perform fin.fn_issue_invoice(v_order,
      case when q.deposit_kobo=0 then 'full'::fin.invoice_kind else 'balance'::fin.invoice_kind end,
      q.total_kobo-q.deposit_kobo);
  end if;
  update ops.bookings set order_id=v_order,deposit_invoice_id=v_deposit_invoice,
    total_kobo=q.total_kobo,deposit_kobo=q.deposit_kobo where id=b.id;
  update ops.quotes set accepted_key=p_idempotency_key where id=q.id;
  perform ops.fn_quote_transition(q.id,'accepted');
  return query select b.id,v_order,v_deposit_invoice;
end $$;
