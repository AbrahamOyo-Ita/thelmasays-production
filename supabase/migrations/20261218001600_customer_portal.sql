-- FND-ID-01, FND-ID-03: customer accounts. A verified email claims the guest records made with it.
-- The portal reads through one security definer function so the rules sit in one place:
-- only a confirmed email counts, a name never matches, and nobody sees another person's records.

-- The caller's email, only once Supabase has confirmed it.
create or replace function crm.my_verified_email() returns text
language sql stable security definer set search_path = '' as $$
  select lower(u.email::text) from auth.users u where u.id = auth.uid() and u.email_confirmed_at is not null
$$;

-- Customer records that belong to the caller: linked to the account, or made as a guest with the verified email.
create or replace function crm.my_customer_ids() returns setof uuid
language sql stable security definer set search_path = '' as $$
  select c.id from crm.customers c
  where c.merged_into_id is null
    and (c.user_id = auth.uid()
         or (c.user_id is null and c.email is not null and c.email = crm.my_verified_email()))
$$;

-- After sign-up and confirmation: link the oldest guest record to the account. Other guest records with the
-- same email stay visible in the portal and wait in the staff merge queue (they are flagged same_email).
create or replace function crm.fn_claim_my_records() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_email text := crm.my_verified_email();
  v_customer uuid;
  v_claimed boolean := false;
begin
  if auth.uid() is null then perform core.raise_error('UNAUTHENTICATED'); end if;
  if v_email is null then perform core.raise_error('FORBIDDEN', 'Confirm your email first.'); end if;
  select id into v_customer from crm.customers where user_id = auth.uid() and merged_into_id is null;
  if v_customer is null then
    select id into v_customer from crm.customers
    where email = v_email and user_id is null and merged_into_id is null
    order by created_at, id limit 1 for update;
    if v_customer is not null then
      update crm.customers set user_id = auth.uid(), email_verified_at = coalesce(email_verified_at, now()) where id = v_customer;
      perform audit.fn_log('customer.claimed', 'customer', v_customer, null, '{}');
      v_claimed := true;
    end if;
  end if;
  return jsonb_build_object('customer_id', v_customer, 'claimed', v_claimed,
    'records', (select count(*) from crm.my_customer_ids()));
end $$;

create or replace function crm.fn_my_portal() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_ids uuid[];
begin
  if auth.uid() is null then perform core.raise_error('UNAUTHENTICATED'); end if;
  if crm.my_verified_email() is null then perform core.raise_error('FORBIDDEN', 'Confirm your email first.'); end if;
  select coalesce(array_agg(id), '{}') into v_ids from crm.my_customer_ids() as t(id);
  return jsonb_build_object(
    'name', (select coalesce(p.full_name, (select c.full_name from crm.customers c where c.id = any (v_ids) order by c.created_at limit 1))
             from core.profiles p where p.id = auth.uid()),
    'enquiries', coalesce((
      select jsonb_agg(jsonb_build_object('reference', e.reference, 'unit', u.name, 'service', e.service_key, 'status', e.status, 'created_at', e.created_at)
             order by e.created_at desc)
      from crm.enquiries e join core.business_units u on u.id = e.business_unit_id
      where e.customer_id = any (v_ids) and e.status <> 'spam'), '[]'),
    'registrations', coalesce((
      select jsonb_agg(jsonb_build_object('reference', r.reference, 'status', r.status, 'hold_expires_at', r.hold_expires_at,
               'cohort', c.name, 'programme', p.title, 'starts_on', c.starts_on, 'ends_on', c.ends_on, 'location', c.location, 'invoice_id', r.invoice_id)
             order by c.starts_on desc)
      from ops.registrations r join ops.cohorts c on c.id = r.cohort_id join ops.programmes p on p.id = c.programme_id
      where r.customer_id = any (v_ids) and r.status <> 'cancelled'), '[]'),
    'invoices', coalesce((
      select jsonb_agg(jsonb_build_object('id', i.id, 'number', i.number, 'unit', u.name, 'description', o.description,
               'total_kobo', b.total_kobo::text, 'outstanding_kobo', b.outstanding_kobo::text, 'payment_status', b.payment_status, 'issued_at', i.issued_at)
             order by i.issued_at desc)
      from fin.invoices i join fin.invoice_balance b on b.invoice_id = i.id join fin.billable_orders o on o.id = i.order_id
      join core.business_units u on u.id = i.business_unit_id
      where i.customer_id = any (v_ids) and i.status = 'issued'), '[]'));
end $$;

-- "Pay now" from the portal: a fresh private pay link for an invoice that is yours and still owes money.
create or replace function fin.fn_my_invoice_link(p_invoice uuid, p_token_hash bytea) returns text
language plpgsql security definer set search_path = '' as $$
declare
  i fin.invoices;
begin
  if auth.uid() is null then perform core.raise_error('UNAUTHENTICATED'); end if;
  select * into i from fin.invoices where id = p_invoice;
  if not found or i.status <> 'issued' or not (i.customer_id in (select crm.my_customer_ids())) then
    perform core.raise_error('NOT_FOUND', 'Invoice not found.');
  end if;
  if (select outstanding_kobo from fin.invoice_balance where invoice_id = i.id) <= 0 then
    perform core.raise_error('INVOICE_SETTLED', 'This invoice is already paid.');
  end if;
  perform core.fn_issue_guest_token('invoice', i.id, p_token_hash);
  return i.number;
end $$;

revoke execute on function crm.my_verified_email(), crm.my_customer_ids(), crm.fn_claim_my_records(), crm.fn_my_portal(),
  fin.fn_my_invoice_link(uuid, bytea) from public;
grant execute on function crm.my_verified_email(), crm.my_customer_ids(), crm.fn_claim_my_records(), crm.fn_my_portal(),
  fin.fn_my_invoice_link(uuid, bytea) to authenticated;

-- invoice.issued (FND-PAY-02) was emitted without customer_id, so the customer rule in ntf.rules never found a
-- recipient. Add the id (ids only, principle 5) when the event is written, instead of editing the applied migration.
create or replace function core.tg_event_customer_id() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.aggregate_type = 'invoice' and not (new.payload ? 'customer_id') then
    new.payload := new.payload || jsonb_build_object('customer_id', (select customer_id from fin.invoices where id = new.aggregate_id));
  end if;
  return new;
end $$;
create trigger domain_events_customer_id before insert on core.domain_events
  for each row when (new.type = 'invoice.issued') execute function core.tg_event_customer_id();
