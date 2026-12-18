-- Narrow staff reads and editable draft quote details.
create or replace function ops.fn_booking_detail(p_booking uuid)
returns table (booking_id uuid, reference text, status ops.booking_status, payment_status fin.payment_status,
  business_unit_id uuid, customer_name text, service_key text, address text, landmark text, access_notes text,
  scheduled_start_at timestamptz, scheduled_end_at timestamptz, total_kobo bigint, deposit_kobo bigint,
  quote_id uuid, order_id uuid, deposit_invoice_id uuid, completed_at timestamptz, out_of_area boolean)
language plpgsql stable security definer set search_path = '' as $$
declare
  b ops.bookings;
begin
  select * into b from ops.bookings where id = p_booking;
  if b.id is null then return; end if;
  if not core.auth_has_permission('booking.read', b.business_unit_id) then
    perform core.raise_error('FORBIDDEN', 'You cannot view this booking.');
  end if;
  return query select b.id, b.reference, b.status, ps.payment_status, b.business_unit_id,
    c.full_name, e.service_key, e.details->>'address', e.details->>'landmark', e.details->>'accessNotes',
    b.scheduled_start_at, b.scheduled_end_at, b.total_kobo, b.deposit_kobo,
    b.quote_id, b.order_id, b.deposit_invoice_id, b.completed_at, b.out_of_area
  from crm.enquiries e join crm.customers c on c.id = e.customer_id
  left join fin.order_payment_status ps on ps.order_id = b.order_id
  where e.id = b.enquiry_id;
end $$;

create or replace function ops.fn_set_quote_terms(p_quote uuid, p_terms text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  q ops.quotes;
begin
  select * into q from ops.quotes where id = p_quote for update;
  if q.id is null then perform core.raise_error('NOT_FOUND', 'Quote not found.'); end if;
  perform core.require_permission('quote.write', q.business_unit_id);
  if q.status <> 'draft' then perform core.raise_error('INVALID_TRANSITION', 'Only a draft quote can be edited.'); end if;
  update ops.quotes set terms = nullif(trim(p_terms), '') where id = q.id;
end $$;

create or replace function ops.fn_remove_quote_line(p_line uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  q ops.quotes;
begin
  select q.* into q from ops.quotes q join ops.quote_lines l on l.quote_id = q.id where l.id = p_line for update of q;
  if q.id is null then perform core.raise_error('NOT_FOUND', 'Quote line not found.'); end if;
  perform core.require_permission('quote.write', q.business_unit_id);
  if q.status <> 'draft' then perform core.raise_error('INVALID_TRANSITION', 'Only a draft quote can be edited.'); end if;
  delete from ops.quote_lines where id = p_line;
end $$;

revoke execute on function ops.fn_booking_detail(uuid), ops.fn_set_quote_terms(uuid,text),
  ops.fn_remove_quote_line(uuid) from public;
grant execute on function ops.fn_booking_detail(uuid), ops.fn_set_quote_terms(uuid,text),
  ops.fn_remove_quote_line(uuid) to authenticated, service_role;
