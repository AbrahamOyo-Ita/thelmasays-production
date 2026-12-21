-- Guest status and checkout RPCs return only what the owner of a live private link needs.
create or replace function core.fn_guest_booking_status(p_reference text, p_token_hash bytea)
returns table (booking_id uuid, booking_status ops.booking_status, quote_id uuid, quote_status ops.quote_status,
  quote_version integer, total_kobo bigint, deposit_kobo bigint, quote_expires_at timestamptz,
  quote_terms text, quote_lines jsonb, deposit_invoice_id uuid, payment_status fin.payment_status,
  scheduled_start_at timestamptz, scheduled_end_at timestamptz, completed_at timestamptz,
  review_submitted boolean, change_requested boolean)
language plpgsql security definer set search_path = '' as $$
declare
  v_enquiry uuid;
  v_quote uuid;
begin
  select e.id into v_enquiry from crm.enquiries e where e.reference = upper(p_reference);
  if v_enquiry is null or not exists (select 1 from core.guest_tokens t where t.record_type = 'enquiry'
    and t.record_id = v_enquiry and t.token_hash = p_token_hash and t.revoked_at is null and t.expires_at > now()) then
    return;
  end if;
  select q.id into v_quote from ops.quotes q where q.enquiry_id = v_enquiry and q.status <> 'draft'
    order by q.version desc limit 1;
  if v_quote is not null and (select status from ops.quotes where id = v_quote) = 'sent' then
    perform ops.fn_quote_transition(v_quote, 'viewed');
  end if;
  return query select b.id, b.status, q.id, q.status, q.version, q.total_kobo, q.deposit_kobo,
    q.expires_at, q.terms,
    coalesce((select jsonb_agg(jsonb_build_object('kind', l.kind, 'label', l.label,
      'quantity', l.quantity, 'unitPriceKobo', l.unit_price_kobo::text, 'amountKobo', l.amount_kobo::text)
      order by l.created_at, l.id) from ops.quote_lines l where l.quote_id = q.id), '[]'::jsonb),
    b.deposit_invoice_id, ps.payment_status, b.scheduled_start_at, b.scheduled_end_at, b.completed_at,
    exists (select 1 from ops.reviews r where r.booking_id = b.id),
    exists (select 1 from ops.booking_change_requests c where c.booking_id = b.id and c.status = 'requested')
  from ops.bookings b left join ops.quotes q on q.id = v_quote
  left join fin.order_payment_status ps on ps.order_id = b.order_id
  where b.enquiry_id = v_enquiry;
end $$;

create or replace function core.fn_guest_checkout_invoice(p_reference text, p_token_hash bytea, p_invoice uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  b ops.bookings;
begin
  select * into b from ops.bookings where reference = upper(p_reference);
  if b.id is null or not exists (select 1 from core.guest_tokens t where t.record_type = 'enquiry'
    and t.record_id = b.enquiry_id and t.token_hash = p_token_hash and t.revoked_at is null and t.expires_at > now()) then
    perform core.raise_error('NOT_FOUND', 'Payment link not found.');
  end if;
  if b.status not in ('awaiting_payment','confirmed','assigned','in_progress','completed') or not exists (
    select 1 from fin.invoices i where i.id = p_invoice and i.order_id = b.order_id and i.status = 'issued'
  ) then perform core.raise_error('NOT_FOUND', 'Invoice not found for this booking.'); end if;
  return p_invoice;
end $$;

revoke execute on function core.fn_guest_booking_status(text,bytea), core.fn_guest_checkout_invoice(text,bytea,uuid) from public;
grant execute on function core.fn_guest_booking_status(text,bytea),
  core.fn_guest_checkout_invoice(text,bytea,uuid) to anon, authenticated, service_role;
