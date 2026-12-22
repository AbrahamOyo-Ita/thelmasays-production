-- R3 reporting (PRD section 22, D-044): one definitions table holds the SQL for every KPI, so a metric means the same everywhere.
-- Metrics run as the signed-in person (security invoker): row level security decides what they can count.

create schema if not exists rpt;
grant usage on schema rpt to authenticated, service_role;

create table rpt.metric_definitions (
  key text primary key check (key ~ '^[a-z_]+$'),
  label text not null,
  description text not null,
  unit text not null check (unit in ('kobo', 'count', 'minutes', 'percent')),
  basis text not null check (basis in ('payment_date', 'created_date', 'confirmed_date', 'scheduled_date', 'as_of_now')),
  -- People without this permission in any business get no figure (null), not a misleading zero.
  permission_key text not null references core.permissions (key),
  -- Parameters: $1 from (inclusive), $2 to (exclusive), $3 business unit or null for all. Returns one numeric value.
  sql text not null,
  position int not null default 0
);
alter table rpt.metric_definitions enable row level security;
revoke all on rpt.metric_definitions from public, anon, authenticated;
grant select on rpt.metric_definitions to authenticated, service_role;
create policy metric_definitions_staff on rpt.metric_definitions for select to authenticated using (core.auth_is_staff());

insert into rpt.metric_definitions (key, label, description, unit, basis, permission_key, position, sql) values
('net_collections', 'Net collections', 'Verified payments minus completed refunds.', 'kobo', 'payment_date', 'finance.read', 1, $q$
  select (select coalesce(sum(t.amount_kobo), 0) from fin.payment_transactions t
          where t.status = 'succeeded' and t.paid_at >= $1 and t.paid_at < $2 and ($3::uuid is null or t.business_unit_id = $3))
       - (select coalesce(sum(r.amount_kobo), 0) from fin.refunds r
          where r.status = 'succeeded' and r.completed_at >= $1 and r.completed_at < $2 and ($3::uuid is null or r.business_unit_id = $3))
$q$),
('outstanding_receivables', 'Outstanding receivables', 'Issued invoices minus what has been paid against them.', 'kobo', 'as_of_now', 'finance.read', 2, $q$
  select coalesce(sum(b.outstanding_kobo), 0) from fin.invoice_balance b join fin.invoices i on i.id = b.invoice_id
  where b.invoice_status = 'issued' and ($3::uuid is null or i.business_unit_id = $3) and $1::timestamptz is not null and $2::timestamptz is not null
$q$),
('confirmed_bookings', 'Confirmed bookings', 'Training seats, ticket orders and vendor spaces confirmed.', 'count', 'confirmed_date', 'crm.enquiry.read', 3, $q$
  select (select count(*) from ops.registration_status_history h join ops.registrations r on r.id = h.registration_id
          where h.to_status = 'confirmed' and h.created_at >= $1 and h.created_at < $2 and ($3::uuid is null or r.business_unit_id = $3))
       + (select count(*) from evt.order_status_history h join evt.orders o on o.id = h.order_id
          where h.to_status = 'confirmed' and h.created_at >= $1 and h.created_at < $2 and ($3::uuid is null or o.business_unit_id = $3))
       + (select count(*) from evt.vendor_status_history h join evt.vendor_applications a on a.id = h.application_id
          where h.to_status = 'confirmed' and h.created_at >= $1 and h.created_at < $2 and ($3::uuid is null or a.business_unit_id = $3))
$q$),
('pending_over_sla', 'Pending enquiries over SLA', 'Open enquiries past their reply-by time with no first response.', 'count', 'as_of_now', 'crm.enquiry.read', 4, $q$
  select count(*) from crm.enquiries e
  where e.status in ('new', 'in_progress') and e.due_at < now() and e.first_response_at is null
    and ($3::uuid is null or e.business_unit_id = $3) and $1::timestamptz is not null and $2::timestamptz is not null
$q$),
('median_first_response', 'Median first response', 'Middle time from enquiry to first reply, for enquiries submitted in the period.', 'minutes', 'created_date', 'crm.enquiry.read', 5, $q$
  select round((percentile_cont(0.5) within group (order by extract(epoch from (e.first_response_at - e.created_at)) / 60))::numeric, 0)
  from crm.enquiries e
  where e.first_response_at is not null and e.created_at >= $1 and e.created_at < $2 and ($3::uuid is null or e.business_unit_id = $3)
$q$),
('booking_conversion', 'Booking conversion', 'Enquiries won, out of enquiries created (spam excluded).', 'percent', 'created_date', 'crm.enquiry.read', 6, $q$
  select case when count(*) filter (where e.status <> 'spam') = 0 then null
    else round(100.0 * count(*) filter (where e.status = 'won') / count(*) filter (where e.status <> 'spam'), 1) end
  from crm.enquiries e where e.created_at >= $1 and e.created_at < $2 and ($3::uuid is null or e.business_unit_id = $3)
$q$),
('tickets_sold', 'Tickets sold', 'Valid and used tickets on orders confirmed in the period.', 'count', 'confirmed_date', 'events.manage', 7, $q$
  select count(*) from evt.tickets t join evt.orders o on o.id = t.order_id
  where t.status in ('valid', 'used') and o.confirmed_at >= $1 and o.confirmed_at < $2 and ($3::uuid is null or o.business_unit_id = $3)
$q$),
('checked_in', 'Checked in', 'People admitted at the door in the period.', 'count', 'scheduled_date', 'events.manage', 8, $q$
  select count(*) from evt.tickets t
  where t.status = 'used' and t.used_at >= $1 and t.used_at < $2 and ($3::uuid is null or t.business_unit_id = $3)
$q$),
('applications_received', 'Applications received', 'HerHaven applications submitted.', 'count', 'created_date', 'herhaven.manage', 9, $q$
  select count(*) from ops.applications a where a.created_at >= $1 and a.created_at < $2 and ($3::uuid is null or a.business_unit_id = $3)
$q$);

-- The one way a figure is computed. Null means "you cannot see this", never zero.
create or replace function rpt.fn_metric(p_key text, p_from timestamptz, p_to timestamptz, p_unit uuid default null) returns numeric
language plpgsql stable security invoker set search_path = '' as $$
declare
  d rpt.metric_definitions;
  v numeric;
begin
  if auth.uid() is null then perform core.raise_error('FORBIDDEN'); end if;
  select * into d from rpt.metric_definitions where key = p_key;
  if not found then perform core.raise_error('NOT_FOUND', 'Unknown metric.'); end if;
  if p_to <= p_from or p_to - p_from > interval '400 days' then perform core.raise_error('VALIDATION_FAILED', 'Choose a period of up to 400 days.'); end if;
  if not exists (select 1 from core.auth_units_with(d.permission_key) u where p_unit is null or u = p_unit) then return null; end if;
  execute d.sql into v using p_from, p_to, p_unit;
  return coalesce(v, case when d.unit in ('minutes', 'percent') then null else 0 end);
end $$;

-- One metric, split by the businesses the caller can see for it.
create or replace function rpt.fn_metric_by_unit(p_key text, p_from timestamptz, p_to timestamptz)
returns table (unit_id uuid, unit_name text, value numeric)
language plpgsql stable security invoker set search_path = '' as $$
#variable_conflict use_column
declare
  d rpt.metric_definitions;
  u record;
begin
  select * into d from rpt.metric_definitions where key = p_key;
  if not found then perform core.raise_error('NOT_FOUND', 'Unknown metric.'); end if;
  for u in select b.id, b.name from core.business_units b where b.status = 'active' and b.id in (select core.auth_units_with(d.permission_key)) order by b.name loop
    unit_id := u.id; unit_name := u.name; value := rpt.fn_metric(p_key, p_from, p_to, u.id);
    return next;
  end loop;
end $$;

-- Twelve monthly points for a trend line (Lagos months).
create or replace function rpt.fn_metric_monthly(p_key text, p_months int default 12, p_unit uuid default null)
returns table (month date, value numeric)
language sql stable security invoker set search_path = '' as $$
  select (m at time zone 'Africa/Lagos')::date, rpt.fn_metric(p_key, m, m + interval '1 month', p_unit)
  from generate_series(date_trunc('month', now() at time zone 'Africa/Lagos') - make_interval(months => least(greatest(p_months, 1), 24) - 1),
                       date_trunc('month', now() at time zone 'Africa/Lagos'), interval '1 month') g(x),
       lateral (select (g.x at time zone 'Africa/Lagos') as m) mm
  order by 1
$$;

revoke execute on function rpt.fn_metric(text, timestamptz, timestamptz, uuid), rpt.fn_metric_by_unit(text, timestamptz, timestamptz), rpt.fn_metric_monthly(text, int, uuid) from public;
grant execute on function rpt.fn_metric(text, timestamptz, timestamptz, uuid), rpt.fn_metric_by_unit(text, timestamptz, timestamptz), rpt.fn_metric_monthly(text, int, uuid) to authenticated;
