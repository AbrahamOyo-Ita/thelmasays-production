-- ENG-005: the existing verified-payment trigger confirms engagement holds atomically with bookings.
create table ops.engagement_resolution_tasks (
  id uuid primary key default core.uuid_v7(),
  booking_id uuid not null unique references ops.bookings(id),
  reason text not null,
  status text not null default 'open' check (status in ('open','resolved')),
  created_at timestamptz not null default now(),
  resolved_at timestamptz
);
alter table ops.engagement_resolution_tasks enable row level security;
revoke all on ops.engagement_resolution_tasks from public,anon,authenticated;
grant select on ops.engagement_resolution_tasks to authenticated;
grant all on ops.engagement_resolution_tasks to service_role;
create policy engagement_resolution_staff_read on ops.engagement_resolution_tasks for select to authenticated using (
  exists(select 1 from ops.bookings b where b.id=booking_id
    and core.auth_has_permission('booking.read',b.business_unit_id)));

create or replace function ops.fn_try_confirm_booking(p_booking uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
declare b ops.bookings; r ops.resource_reservations; v_paid bigint;
begin
  select * into b from ops.bookings where id=p_booking for update;
  if b.id is null or b.status<>'awaiting_payment' or b.scheduled_start_at is null
    or b.deposit_kobo is null then return false; end if;
  if b.deposit_kobo>0 then
    select coalesce(sum(a.amount_kobo) filter(where t.status='succeeded'),0)::bigint into v_paid
    from fin.payment_allocations a join fin.payment_transactions t on t.id=a.transaction_id
    where a.invoice_id=b.deposit_invoice_id;
    if v_paid<b.deposit_kobo then return false; end if;
  end if;
  if b.kind in ('coaching','engagement') then
    select r0.* into r from ops.resource_reservations r0 where r0.booking_id=b.id
      order by (r0.status in ('held','confirmed')) desc,r0.created_at desc limit 1 for update of r0;
    if r.id is null then perform core.raise_error('NOT_FOUND','Calendar reservation not found.'); end if;
    if r.status='held' and r.expires_at>now() then
      perform ops.fn_reservation_transition(r.id,'confirmed','Verified payment or accepted no-deposit quote');
    elsif r.status<>'confirmed' then
      if r.status='held' then perform ops.fn_reservation_transition(r.id,'expired','Hold timer elapsed'); end if;
      if (select status from ops.resource_reservations where id=r.id)='expired' then
        perform ops.fn_reservation_transition(r.id,'resolution','Payment or acceptance arrived after hold expiry');
      end if;
      if b.kind='coaching' then
        insert into ops.coaching_resolution_tasks(booking_id,reason)
          values(b.id,'Payment received after reservation expiry') on conflict(booking_id) do nothing;
        perform core.fn_emit_event('coaching.payment_resolution','booking',b.id,b.business_unit_id,
          jsonb_build_object('reservation_id',r.id));
      else
        insert into ops.engagement_resolution_tasks(booking_id,reason)
          values(b.id,'Engagement hold expired before confirmation') on conflict(booking_id) do nothing;
        perform core.fn_emit_event('engagement.payment_resolution','booking',b.id,b.business_unit_id,
          jsonb_build_object('reservation_id',r.id));
      end if;
      return false;
    end if;
  end if;
  perform ops.fn_booking_transition(b.id,'confirmed');
  return true;
end $$;
