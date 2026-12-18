-- CLN-010/011/012/013: completion evidence, reviews, guest changes and disputes.
create table ops.job_photos (
  id uuid primary key default core.uuid_v7(),
  booking_id uuid not null references ops.bookings(id),
  business_unit_id uuid not null references core.business_units(id),
  storage_key text not null unique check (char_length(storage_key) between 8 and 500),
  content_type text not null check (content_type in ('image/jpeg','image/png','image/webp')),
  uploaded_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references auth.users(id)
);
create table ops.job_completions (
  id uuid primary key default core.uuid_v7(),
  booking_id uuid not null unique references ops.bookings(id),
  business_unit_id uuid not null references core.business_units(id),
  photo_id uuid references ops.job_photos(id),
  photo_waived boolean not null default false,
  waiver_reason text,
  completed_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references auth.users(id),
  check ((photo_id is not null) <> photo_waived),
  check (not photo_waived or char_length(trim(waiver_reason)) >= 5)
);
create table ops.reviews (
  id uuid primary key default core.uuid_v7(),
  booking_id uuid not null unique references ops.bookings(id),
  business_unit_id uuid not null references core.business_units(id),
  rating integer not null check (rating between 1 and 5),
  body text check (char_length(body) <= 2000),
  idempotency_key uuid not null unique,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references auth.users(id)
);
create type ops.change_kind as enum ('reschedule','cancel');
create type ops.change_status as enum ('requested','approved','denied');
create table ops.booking_change_requests (
  id uuid primary key default core.uuid_v7(),
  booking_id uuid not null references ops.bookings(id),
  business_unit_id uuid not null references core.business_units(id),
  kind ops.change_kind not null,
  status ops.change_status not null default 'requested',
  requested_start_at timestamptz,
  requested_end_at timestamptz,
  reason text not null check (char_length(trim(reason)) between 5 and 500),
  decision_reason text,
  idempotency_key uuid not null unique,
  decided_by uuid references auth.users(id),
  decided_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references auth.users(id),
  check (kind <> 'reschedule' or (requested_start_at is not null and requested_end_at > requested_start_at))
);
create unique index change_one_open_idx on ops.booking_change_requests (booking_id) where status = 'requested';

create table ops.cancellation_policies (
  business_unit_id uuid primary key references core.business_units(id),
  cutoff_hours integer check (cutoff_hours between 0 and 720),
  refund_percent integer check (refund_percent between 0 and 100),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references auth.users(id)
);
create trigger job_photos_updated before update on ops.job_photos for each row execute function core.tg_set_updated_at();
create trigger job_completions_updated before update on ops.job_completions for each row execute function core.tg_set_updated_at();
create trigger reviews_updated before update on ops.reviews for each row execute function core.tg_set_updated_at();
create trigger changes_updated before update on ops.booking_change_requests for each row execute function core.tg_set_updated_at();
create trigger cancellation_policies_updated before update on ops.cancellation_policies for each row execute function core.tg_set_updated_at();

alter table ops.job_photos enable row level security;
alter table ops.job_completions enable row level security;
alter table ops.reviews enable row level security;
alter table ops.booking_change_requests enable row level security;
alter table ops.cancellation_policies enable row level security;
revoke all on ops.job_photos, ops.job_completions, ops.reviews, ops.booking_change_requests, ops.cancellation_policies
  from public, anon, authenticated;
grant select on ops.job_photos, ops.job_completions, ops.reviews, ops.booking_change_requests, ops.cancellation_policies
  to authenticated;
grant all on ops.job_photos, ops.job_completions, ops.reviews, ops.booking_change_requests, ops.cancellation_policies
  to service_role;
create policy job_photos_staff_read on ops.job_photos for select to authenticated using (
  core.auth_has_permission('booking.read', business_unit_id) or
  exists (select 1 from ops.booking_assignments a where a.booking_id = job_photos.booking_id
    and a.staff_id = auth.uid() and a.cancelled_at is null));
create policy job_completions_staff_read on ops.job_completions for select to authenticated using (
  core.auth_has_permission('booking.read', business_unit_id) or
  exists (select 1 from ops.booking_assignments a where a.booking_id = job_completions.booking_id
    and a.staff_id = auth.uid() and a.cancelled_at is null));
create policy reviews_staff_read on ops.reviews for select to authenticated using (
  core.auth_has_permission('booking.read', business_unit_id));
create policy changes_staff_read on ops.booking_change_requests for select to authenticated using (
  core.auth_has_permission('booking.read', business_unit_id));
create policy cancellation_policies_staff_read on ops.cancellation_policies for select to authenticated using (
  core.auth_has_permission('quote.write', business_unit_id));

-- A direct status write by service role still cannot mark a job complete without evidence.
create or replace function ops.tg_completion_guard() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.status = 'completed' and old.status is distinct from 'completed' and not exists (
    select 1 from ops.job_completions where booking_id = new.id) then
    perform core.raise_error('VALIDATION_FAILED', 'Add a completion photo or manager waiver first.');
  end if;
  return new;
end $$;
create trigger completion_guard before update of status on ops.bookings
  for each row execute function ops.tg_completion_guard();

create or replace function ops.fn_record_job_photo(p_booking uuid, p_storage_key text, p_content_type text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  b ops.bookings;
  v_id uuid;
begin
  select * into b from ops.bookings where id = p_booking;
  if b.id is null then perform core.raise_error('NOT_FOUND', 'Booking not found.'); end if;
  if p_content_type not in ('image/jpeg','image/png','image/webp') then
    perform core.raise_error('VALIDATION_FAILED', 'Use a JPG, PNG or WEBP photo.');
  end if;
  insert into ops.job_photos (booking_id, business_unit_id, storage_key, content_type, uploaded_by, created_by)
  values (b.id, b.business_unit_id, p_storage_key, p_content_type, auth.uid(), auth.uid()) returning id into v_id;
  return v_id;
end $$;

create or replace function ops.fn_start_job(p_booking uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform ops.fn_booking_transition(p_booking, 'in_progress');
end $$;

create or replace function ops.fn_complete_job(p_booking uuid, p_photo_storage_key text, p_waive boolean, p_reason text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  b ops.bookings;
  v_photo uuid;
begin
  select * into b from ops.bookings where id = p_booking for update;
  if b.id is null then perform core.raise_error('NOT_FOUND', 'Booking not found.'); end if;
  if auth.uid() is not null and not (
    core.auth_has_permission('booking.write', b.business_unit_id) or
    exists (select 1 from ops.booking_assignments where booking_id = b.id and staff_id = auth.uid() and cancelled_at is null)
  ) then perform core.raise_error('FORBIDDEN', 'This job is not assigned to you.'); end if;
  if b.status <> 'in_progress' then perform core.raise_error('INVALID_TRANSITION', 'Start the job before completing it.'); end if;
  if p_waive then
    perform core.require_permission('booking.write', b.business_unit_id);
    if char_length(trim(coalesce(p_reason, ''))) < 5 then
      perform core.raise_error('VALIDATION_FAILED', 'Add a reason for waiving the photo.');
    end if;
  else
    select id into v_photo from ops.job_photos where booking_id = b.id and storage_key = p_photo_storage_key;
    if v_photo is null then perform core.raise_error('VALIDATION_FAILED', 'Upload a completion photo first.'); end if;
  end if;
  insert into ops.job_completions (booking_id, business_unit_id, photo_id, photo_waived, waiver_reason, completed_by, created_by)
  values (b.id, b.business_unit_id, v_photo, p_waive, case when p_waive then trim(p_reason) else null end, auth.uid(), auth.uid());
  if p_waive then perform audit.fn_log('booking.photo_waived', 'booking', b.id, b.business_unit_id,
    jsonb_build_object('completion_id', (select id from ops.job_completions where booking_id = b.id))); end if;
  perform ops.fn_booking_transition(b.id, 'completed');
end $$;

create or replace function core.fn_submit_guest_review(p_reference text, p_token_hash bytea, p_rating integer,
  p_body text, p_idempotency_key uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  b ops.bookings;
  v_id uuid;
begin
  select * into b from ops.bookings where reference = upper(p_reference);
  if b.id is null or not exists (select 1 from core.guest_tokens t where t.record_type = 'enquiry'
    and t.record_id = b.enquiry_id and t.token_hash = p_token_hash and t.revoked_at is null and t.expires_at > now()) then
    perform core.raise_error('NOT_FOUND', 'Review link not found.');
  end if;
  if b.status <> 'completed' then perform core.raise_error('INVALID_TRANSITION', 'Only completed jobs can be reviewed.'); end if;
  if p_rating not between 1 and 5 or p_idempotency_key is null then
    perform core.raise_error('VALIDATION_FAILED', 'Choose a rating from one to five.');
  end if;
  select id into v_id from ops.reviews where booking_id = b.id;
  if v_id is not null then return v_id; end if;
  insert into ops.reviews (booking_id, business_unit_id, rating, body, idempotency_key)
  values (b.id, b.business_unit_id, p_rating, nullif(trim(p_body), ''), p_idempotency_key) returning id into v_id;
  perform core.fn_emit_event('booking.reviewed', 'booking', b.id, b.business_unit_id,
    jsonb_build_object('reference', b.reference, 'review_id', v_id));
  return v_id;
end $$;

create or replace function core.fn_request_booking_change(p_reference text, p_token_hash bytea,
  p_kind ops.change_kind, p_reason text, p_start timestamptz, p_end timestamptz, p_key uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  b ops.bookings;
  v_id uuid;
  v_existing ops.booking_change_requests;
begin
  select * into b from ops.bookings where reference = upper(p_reference) for update;
  if b.id is null or not exists (select 1 from core.guest_tokens t where t.record_type = 'enquiry'
    and t.record_id = b.enquiry_id and t.token_hash = p_token_hash and t.revoked_at is null and t.expires_at > now()) then
    perform core.raise_error('NOT_FOUND', 'Booking link not found.');
  end if;
  if b.status not in ('awaiting_payment','confirmed','assigned') then
    perform core.raise_error('INVALID_TRANSITION', 'This booking cannot be changed from the status page.');
  end if;
  if char_length(trim(p_reason)) < 5 or p_key is null then
    perform core.raise_error('VALIDATION_FAILED', 'Add a reason and request key.');
  end if;
  if p_kind = 'reschedule' and (p_start is null or p_end <= p_start or p_start < now()) then
    perform core.raise_error('VALIDATION_FAILED', 'Choose a future time.');
  end if;
  select * into v_existing from ops.booking_change_requests where idempotency_key = p_key;
  if v_existing.id is not null then
    if v_existing.booking_id <> b.id or v_existing.kind <> p_kind or v_existing.reason <> trim(p_reason)
      or v_existing.requested_start_at is distinct from p_start or v_existing.requested_end_at is distinct from p_end then
      perform core.raise_error('IDEMPOTENCY_CONFLICT', 'This key belongs to another change request.');
    end if;
    return v_existing.id;
  end if;
  insert into ops.booking_change_requests (booking_id, business_unit_id, kind, reason, requested_start_at, requested_end_at, idempotency_key)
  values (b.id, b.business_unit_id, p_kind, trim(p_reason), p_start, p_end, p_key) returning id into v_id;
  perform core.fn_emit_event('booking.change_requested', 'booking', b.id, b.business_unit_id,
    jsonb_build_object('reference', b.reference, 'request_id', v_id, 'kind', p_kind));
  return v_id;
end $$;

create or replace function ops.fn_decide_booking_change(p_request uuid, p_approve boolean, p_reason text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  r ops.booking_change_requests;
  b ops.bookings;
  v_paid bigint;
  v_policy ops.cancellation_policies;
  v_claims text;
  v_refund uuid;
  v_actor uuid;
begin
  select * into r from ops.booking_change_requests where id = p_request for update;
  if r.id is null then perform core.raise_error('NOT_FOUND', 'Change request not found.'); end if;
  perform core.require_permission('booking.write', r.business_unit_id);
  if r.status <> 'requested' then perform core.raise_error('INVALID_TRANSITION', 'This request has been decided.'); end if;
  select * into b from ops.bookings where id = r.booking_id for update;
  if p_approve then
    if r.kind = 'reschedule' then
      if b.status = 'assigned' then perform core.raise_error('BOOKING_SLOT_UNAVAILABLE', 'Unassign staff before rescheduling.'); end if;
      update ops.bookings set scheduled_start_at = r.requested_start_at, scheduled_end_at = r.requested_end_at where id = b.id;
      perform core.fn_emit_event('booking.rescheduled', 'booking', b.id, b.business_unit_id,
        jsonb_build_object('reference', b.reference, 'request_id', r.id));
    else
      select coalesce(sum(a.amount_kobo), 0)::bigint into v_paid from fin.payment_allocations a
      join fin.payment_transactions t on t.id = a.transaction_id and t.status = 'succeeded'
      where a.invoice_id = b.deposit_invoice_id;
      if v_paid > 0 then
        select * into v_policy from ops.cancellation_policies where business_unit_id = b.business_unit_id;
        if v_policy.refund_percent is null or v_policy.cutoff_hours is null then
          perform core.raise_error('VALIDATION_FAILED', 'Set the cancellation policy before approving a paid cancellation.');
        end if;
        if b.scheduled_start_at is not null and b.scheduled_start_at - now() >= make_interval(hours => v_policy.cutoff_hours) and
          v_policy.refund_percent > 0 then
          -- The policy-bound manager decision is the privileged entry point. The finance
          -- function still performs balance checks and creates a pending refund for Finance.
          v_claims := current_setting('request.jwt.claims', true);
          v_actor := auth.uid();
          perform set_config('request.jwt.claims', '{"role":"service_role"}', true);
          v_refund := fin.fn_request_refund(b.deposit_invoice_id, (v_paid * v_policy.refund_percent) / 100,
            'Approved booking cancellation');
          perform set_config('request.jwt.claims', v_claims, true);
          update fin.refunds set requested_by = v_actor where id = v_refund;
        end if;
      end if;
      perform ops.fn_booking_transition(b.id, 'cancelled', r.reason);
    end if;
  end if;
  update ops.booking_change_requests set status = (case when p_approve then 'approved' else 'denied' end)::ops.change_status,
    decision_reason = nullif(trim(p_reason), ''), decided_by = auth.uid(), decided_at = now() where id = r.id;
  perform core.fn_emit_event('booking.change_decided', 'booking', b.id, b.business_unit_id,
    jsonb_build_object('reference', b.reference, 'request_id', r.id, 'approved', p_approve));
end $$;

create or replace function core.fn_open_guest_dispute(p_reference text, p_token_hash bytea, p_reason text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  b ops.bookings;
begin
  select * into b from ops.bookings where reference = upper(p_reference) for update;
  if b.id is null or not exists (select 1 from core.guest_tokens t where t.record_type = 'enquiry'
    and t.record_id = b.enquiry_id and t.token_hash = p_token_hash and t.revoked_at is null and t.expires_at > now()) then
    perform core.raise_error('NOT_FOUND', 'Booking link not found.');
  end if;
  if char_length(trim(p_reason)) < 5 then perform core.raise_error('VALIDATION_FAILED', 'Tell us what happened.'); end if;
  perform ops.fn_booking_transition(b.id, 'disputed', trim(p_reason));
end $$;

create or replace function ops.fn_resolve_dispute(p_booking uuid, p_to ops.booking_status, p_note text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  b ops.bookings;
begin
  select * into b from ops.bookings where id = p_booking for update;
  if b.id is null then perform core.raise_error('NOT_FOUND', 'Booking not found.'); end if;
  perform core.require_permission('booking.write', b.business_unit_id);
  if b.status <> 'disputed' or p_to not in ('completed','cancelled') or char_length(trim(p_note)) < 5 then
    perform core.raise_error('INVALID_TRANSITION', 'Add a resolution note and choose an outcome.');
  end if;
  perform ops.fn_booking_transition(b.id, p_to, trim(p_note));
end $$;

create or replace function ops.fn_save_cancellation_policy(p_unit uuid, p_cutoff_hours integer, p_refund_percent integer)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform core.require_permission('quote.write', p_unit);
  insert into ops.cancellation_policies (business_unit_id, cutoff_hours, refund_percent, created_by)
  values (p_unit, p_cutoff_hours, p_refund_percent, auth.uid())
  on conflict (business_unit_id) do update set cutoff_hours = excluded.cutoff_hours,
    refund_percent = excluded.refund_percent;
  perform audit.fn_log('booking.cancellation_policy_saved', 'business_unit', p_unit, p_unit,
    jsonb_build_object('cutoff_hours', p_cutoff_hours, 'refund_percent', p_refund_percent));
end $$;


revoke execute on function ops.fn_record_job_photo(uuid,text,text), ops.fn_start_job(uuid),
  ops.fn_complete_job(uuid,text,boolean,text), core.fn_submit_guest_review(text,bytea,integer,text,uuid),
  core.fn_request_booking_change(text,bytea,ops.change_kind,text,timestamptz,timestamptz,uuid),
  ops.fn_decide_booking_change(uuid,boolean,text), core.fn_open_guest_dispute(text,bytea,text),
  ops.fn_resolve_dispute(uuid,ops.booking_status,text), ops.fn_save_cancellation_policy(uuid,integer,integer) from public;
grant execute on function ops.fn_record_job_photo(uuid,text,text) to service_role;
grant execute on function ops.fn_start_job(uuid), ops.fn_complete_job(uuid,text,boolean,text),
  ops.fn_decide_booking_change(uuid,boolean,text), ops.fn_resolve_dispute(uuid,ops.booking_status,text),
  ops.fn_save_cancellation_policy(uuid,integer,integer) to authenticated, service_role;
grant execute on function core.fn_submit_guest_review(text,bytea,integer,text,uuid),
  core.fn_request_booking_change(text,bytea,ops.change_kind,text,timestamptz,timestamptz,uuid),
  core.fn_open_guest_dispute(text,bytea,text) to anon, authenticated, service_role;
