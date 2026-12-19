-- TRN-004..006: sessions and attendance, a completion rule per programme, and certificates that only a person
-- can issue, each with an unguessable number and a public verify page. HerHaven reuses all of it (D-036).

-- ---------------------------------------------------------------- completion rule (TRN-005)
alter table ops.programmes
  add column min_attendance_pct int not null default 80 check (min_attendance_pct between 0 and 100),
  add column requires_assessment boolean not null default false;

create or replace function ops.fn_set_completion_rule(p_programme uuid, p_pct int, p_assessment boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare
  p ops.programmes;
begin
  select * into p from ops.programmes where id = p_programme for update;
  if not found then perform core.raise_error('NOT_FOUND', 'Programme not found.'); end if;
  perform core.require_permission('training.manage', p.business_unit_id);
  if p_pct is null or p_pct not between 0 and 100 then perform core.raise_error('VALIDATION_FAILED', 'Choose an attendance level from 0 to 100 percent.'); end if;
  update ops.programmes set min_attendance_pct = p_pct, requires_assessment = coalesce(p_assessment, false) where id = p.id;
  perform audit.fn_log('programme.completion_rule_set', 'programme', p.id, p.business_unit_id,
    jsonb_build_object('min_attendance_pct', p_pct, 'requires_assessment', coalesce(p_assessment, false)));
end $$;

-- ---------------------------------------------------------------- sessions (TRN-004)
create table ops.cohort_sessions (
  id uuid primary key default core.uuid_v7(),
  cohort_id uuid not null references ops.cohorts (id),
  business_unit_id uuid not null references core.business_units (id),
  starts_at timestamptz not null,
  title text not null check (char_length(btrim(title)) between 2 and 120),
  created_by uuid references auth.users (id),
  created_at timestamptz not null default now(),
  unique (cohort_id, starts_at)
);
create index cohort_sessions_idx on ops.cohort_sessions (cohort_id, starts_at);

create type ops.attendance_mark as enum ('present', 'late', 'absent', 'excused');

create table ops.attendance (
  session_id uuid not null references ops.cohort_sessions (id) on delete cascade,
  registration_id uuid not null references ops.registrations (id),
  business_unit_id uuid not null references core.business_units (id),
  mark ops.attendance_mark not null,
  recorded_by uuid references auth.users (id),
  recorded_at timestamptz not null default now(),
  primary key (session_id, registration_id)
);
create index attendance_registration_idx on ops.attendance (registration_id);

alter table ops.registrations add column assessment_passed boolean;

create or replace function ops.can_take_attendance(p_unit uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select core.auth_has_permission('training.manage', p_unit) or core.auth_has_permission('training.attendance.write', p_unit)
$$;

create or replace function ops.fn_save_session(p_id uuid, p_cohort uuid, p_starts_at timestamptz, p_title text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  c ops.cohorts;
  v_id uuid;
begin
  select * into c from ops.cohorts where id = coalesce((select cohort_id from ops.cohort_sessions where id = p_id), p_cohort);
  if not found then perform core.raise_error('NOT_FOUND', 'Cohort not found.'); end if;
  perform core.require_permission('training.manage', c.business_unit_id);
  if c.status = 'cancelled' then perform core.raise_error('VALIDATION_FAILED', 'This cohort is cancelled.'); end if;
  if p_starts_at is null then perform core.raise_error('VALIDATION_FAILED', 'Choose when the session starts.'); end if;
  if (p_starts_at at time zone 'Africa/Lagos')::date not between c.starts_on - 1 and c.ends_on + 1 then
    perform core.raise_error('VALIDATION_FAILED', 'Sessions must fall within the cohort dates.');
  end if;
  if p_id is null then
    insert into ops.cohort_sessions (cohort_id, business_unit_id, starts_at, title, created_by)
    values (c.id, c.business_unit_id, p_starts_at, btrim(p_title), auth.uid()) returning id into v_id;
  else
    update ops.cohort_sessions set starts_at = p_starts_at, title = btrim(p_title) where id = p_id returning id into v_id;
  end if;
  return v_id;
exception when unique_violation then
  perform core.raise_error('VALIDATION_FAILED', 'This cohort already has a session at that time.');
  return null;
end $$;

create or replace function ops.fn_delete_session(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  s ops.cohort_sessions;
begin
  select * into s from ops.cohort_sessions where id = p_id for update;
  if not found then perform core.raise_error('NOT_FOUND', 'Session not found.'); end if;
  perform core.require_permission('training.manage', s.business_unit_id);
  if exists (select 1 from ops.attendance where session_id = p_id) then
    perform core.raise_error('VALIDATION_FAILED', 'Attendance is already recorded for this session, so it stays.');
  end if;
  delete from ops.cohort_sessions where id = p_id;
end $$;

-- p_marks: [{"registration_id": "...", "mark": "present"}]. Staff can save the same session again to correct it.
create or replace function ops.fn_record_attendance(p_session uuid, p_marks jsonb) returns int
language plpgsql security definer set search_path = '' as $$
declare
  s ops.cohort_sessions;
  v_count int;
begin
  select * into s from ops.cohort_sessions where id = p_session;
  if not found then perform core.raise_error('NOT_FOUND', 'Session not found.'); end if;
  if auth.uid() is null or not ops.can_take_attendance(s.business_unit_id) then perform core.raise_error('FORBIDDEN'); end if;
  if s.starts_at > now() + interval '1 hour' then
    perform core.raise_error('VALIDATION_FAILED', 'You can take attendance from 1 hour before the session starts.');
  end if;
  if jsonb_typeof(p_marks) <> 'array' or jsonb_array_length(p_marks) = 0 then
    perform core.raise_error('VALIDATION_FAILED', 'Mark at least one person.');
  end if;
  if exists (
    select 1 from jsonb_array_elements(p_marks) m
    where not (m ->> 'mark' in ('present', 'late', 'absent', 'excused'))
       or not exists (select 1 from ops.registrations r where r.id::text = m ->> 'registration_id' and r.cohort_id = s.cohort_id and r.status = 'confirmed')
  ) then
    perform core.raise_error('VALIDATION_FAILED', 'Only confirmed people in this cohort can be marked.');
  end if;
  insert into ops.attendance (session_id, registration_id, business_unit_id, mark, recorded_by)
  select s.id, (m ->> 'registration_id')::uuid, s.business_unit_id, (m ->> 'mark')::ops.attendance_mark, auth.uid()
  from jsonb_array_elements(p_marks) m
  on conflict (session_id, registration_id) do update set mark = excluded.mark, recorded_by = excluded.recorded_by, recorded_at = now();
  get diagnostics v_count = row_count;
  perform audit.fn_log('attendance.recorded', 'session', s.id, s.business_unit_id, jsonb_build_object('marked', v_count));
  perform core.fn_emit_event('training.attendance.recorded', 'session', s.id, s.business_unit_id, jsonb_build_object('cohort_id', s.cohort_id, 'marked', v_count));
  return v_count;
end $$;

create or replace function ops.fn_record_assessment(p_registration uuid, p_passed boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare
  r ops.registrations;
begin
  select * into r from ops.registrations where id = p_registration for update;
  if not found then perform core.raise_error('NOT_FOUND', 'Registration not found.'); end if;
  perform core.require_permission('training.manage', r.business_unit_id);
  if r.status <> 'confirmed' then perform core.raise_error('VALIDATION_FAILED', 'Only confirmed people can be assessed.'); end if;
  update ops.registrations set assessment_passed = p_passed where id = r.id;
  perform audit.fn_log('registration.assessment_recorded', 'registration', r.id, r.business_unit_id, jsonb_build_object('passed', p_passed));
end $$;

-- Attendance percentage over sessions that have started. Excused sessions do not count against anyone.
create or replace function ops.completion_of(p_registration uuid)
returns table (held int, attended int, excused int, pct int, min_pct int, needs_assessment boolean, assessment_passed boolean, eligible boolean, reason text)
language sql stable security definer set search_path = '' as $$
  with r as (
    select g.id, g.cohort_id, g.status, g.assessment_passed, p.min_attendance_pct, p.requires_assessment
    from ops.registrations g join ops.cohorts c on c.id = g.cohort_id join ops.programmes p on p.id = c.programme_id
    where g.id = p_registration
  ), counts as (
    select
      (select count(*)::int from ops.cohort_sessions s where s.cohort_id = r.cohort_id and s.starts_at <= now()) as held,
      (select count(*)::int from ops.attendance a join ops.cohort_sessions s on s.id = a.session_id
        where a.registration_id = r.id and s.starts_at <= now() and a.mark in ('present', 'late')) as attended,
      (select count(*)::int from ops.attendance a join ops.cohort_sessions s on s.id = a.session_id
        where a.registration_id = r.id and s.starts_at <= now() and a.mark = 'excused') as excused
    from r
  ), calc as (
    select c.*, case when c.held - c.excused <= 0 then 0 else (100 * c.attended) / (c.held - c.excused) end as pct from counts c
  )
  select calc.held, calc.attended, calc.excused, calc.pct, r.min_attendance_pct, r.requires_assessment, r.assessment_passed,
    (r.status = 'confirmed' and calc.held > 0 and calc.pct >= r.min_attendance_pct and (not r.requires_assessment or r.assessment_passed is true)),
    case
      when r.status <> 'confirmed' then 'Not a confirmed registration.'
      when calc.held = 0 then 'No sessions have taken place yet.'
      when calc.pct < r.min_attendance_pct then format('Attendance is %s%%; the rule needs %s%%.', calc.pct, r.min_attendance_pct)
      when r.requires_assessment and r.assessment_passed is not true then 'The assessment is not marked as passed.'
      else null
    end
  from r, calc
$$;

-- ---------------------------------------------------------------- certificates (TRN-006)
create type ops.certificate_status as enum ('valid', 'revoked');

create table ops.certificates (
  id uuid primary key default core.uuid_v7(),
  -- Random, not sequential: the verify page is public, so numbers must not be guessable or countable.
  number text not null unique check (number ~ '^TC-[2-9A-Z]{5}-[2-9A-Z]{5}$'),
  registration_id uuid not null unique references ops.registrations (id),
  business_unit_id uuid not null references core.business_units (id),
  -- Printed details are fixed at issue, like paper.
  holder_name text not null check (char_length(holder_name) between 1 and 160),
  programme_title text not null,
  cohort_name text not null,
  completed_on date not null,
  attendance_pct int not null check (attendance_pct between 0 and 100),
  override_reason text check (override_reason is null or char_length(btrim(override_reason)) between 10 and 500),
  status ops.certificate_status not null default 'valid',
  revoked_reason text,
  issued_by uuid references auth.users (id),
  issued_at timestamptz not null default now()
);
create index certificates_unit_idx on ops.certificates (business_unit_id, issued_at desc);

create table ops.certificate_status_history (
  id uuid primary key default core.uuid_v7(),
  certificate_id uuid not null references ops.certificates (id),
  from_status ops.certificate_status,
  to_status ops.certificate_status not null,
  reason text,
  actor_id uuid,
  created_at timestamptz not null default now()
);
create trigger certificate_status_audit after insert on ops.certificate_status_history
  for each row execute function audit.tg_status_history('certificate', 'certificate', 'certificate_id', 'ops.certificates');

-- A person approves; the database checks the rule. Below the rule needs a written reason (kept on the certificate).
create or replace function ops.fn_approve_completion(p_registration uuid, p_override_reason text default null) returns text
language plpgsql security definer set search_path = '' as $$
declare
  r ops.registrations;
  c ops.cohorts;
  p ops.programmes;
  k record;
  v_name text;
  v_number text;
  v_id uuid;
begin
  select * into r from ops.registrations where id = p_registration for update;
  if not found then perform core.raise_error('NOT_FOUND', 'Registration not found.'); end if;
  perform core.require_permission('training.manage', r.business_unit_id);
  if auth.uid() is null then perform core.raise_error('UNAUTHENTICATED'); end if;
  select * into c from ops.cohorts where id = r.cohort_id;
  select * into p from ops.programmes where id = c.programme_id;
  if c.status not in ('running', 'completed') then perform core.raise_error('VALIDATION_FAILED', 'Start the cohort before approving completion.'); end if;
  if r.status <> 'confirmed' then perform core.raise_error('VALIDATION_FAILED', 'Only confirmed people can complete.'); end if;
  if exists (select 1 from ops.certificates where registration_id = r.id) then
    perform core.raise_error('VALIDATION_FAILED', 'A certificate already exists for this person.');
  end if;
  select * into k from ops.completion_of(r.id);
  if not k.eligible then
    if p_override_reason is null or char_length(btrim(p_override_reason)) < 10 then
      perform core.raise_error('VALIDATION_FAILED', k.reason || ' To approve anyway, give a reason of at least 10 characters.');
    end if;
  end if;
  select full_name into v_name from crm.customers where id = r.customer_id;
  for attempt in 1 .. 8 loop
    v_number := 'TC-' || core.random_code(5) || '-' || core.random_code(5);
    begin
      insert into ops.certificates (number, registration_id, business_unit_id, holder_name, programme_title, cohort_name, completed_on,
        attendance_pct, override_reason, issued_by)
      values (v_number, r.id, r.business_unit_id, coalesce(nullif(btrim(v_name), ''), 'Participant'), p.title, c.name,
        least(c.ends_on, (now() at time zone 'Africa/Lagos')::date), k.pct, case when k.eligible then null else btrim(p_override_reason) end, auth.uid())
      returning id into v_id;
      exit;
    exception when unique_violation then
      if attempt = 8 then raise; end if;
    end;
  end loop;
  insert into ops.certificate_status_history (certificate_id, from_status, to_status, actor_id) values (v_id, null, 'valid', auth.uid());
  perform core.fn_emit_event('training.certificate.issued', 'certificate', v_id, r.business_unit_id,
    jsonb_build_object('reference', v_number, 'registration_id', r.id, 'customer_id', r.customer_id, 'override', not k.eligible));
  return v_number;
end $$;

create or replace function ops.fn_certificate_transition(p_id uuid, p_to ops.certificate_status, p_reason text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  x ops.certificates;
begin
  select * into x from ops.certificates where id = p_id for update;
  if not found then perform core.raise_error('NOT_FOUND', 'Certificate not found.'); end if;
  perform core.require_permission('training.manage', x.business_unit_id);
  if (x.status, p_to) <> ('valid'::ops.certificate_status, 'revoked'::ops.certificate_status) then
    perform core.raise_error('INVALID_TRANSITION', format('A certificate cannot go from %s to %s.', x.status, p_to));
  end if;
  if p_reason is null or char_length(btrim(p_reason)) < 10 then
    perform core.raise_error('VALIDATION_FAILED', 'Say why, in at least 10 characters.');
  end if;
  update ops.certificates set status = p_to, revoked_reason = btrim(p_reason) where id = x.id;
  insert into ops.certificate_status_history (certificate_id, from_status, to_status, reason, actor_id) values (x.id, x.status, p_to, btrim(p_reason), auth.uid());
  perform core.fn_emit_event('training.certificate.' || p_to::text, 'certificate', x.id, x.business_unit_id, jsonb_build_object('reference', x.number));
end $$;

-- Public verify page: what is printed on the certificate and whether it still stands. Nothing else.
create or replace function ops.fn_verify_certificate(p_number text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('number', x.number, 'holder_name', x.holder_name, 'programme', x.programme_title, 'cohort', x.cohort_name,
    'unit', u.name, 'completed_on', x.completed_on, 'issued_at', x.issued_at, 'status', x.status)
  from ops.certificates x join core.business_units u on u.id = x.business_unit_id
  where x.number = upper(btrim(p_number))
$$;

-- Class list for the cohort screen: one row per confirmed person with progress towards completion.
create or replace function ops.fn_cohort_roster(p_cohort uuid)
returns table (registration_id uuid, reference text, name text, held int, attended int, excused int, pct int, min_pct int,
  needs_assessment boolean, assessment_passed boolean, eligible boolean, reason text, certificate_id uuid, certificate_number text, certificate_status ops.certificate_status)
language plpgsql stable security definer set search_path = '' as $$
declare
  c ops.cohorts;
begin
  select * into c from ops.cohorts where id = p_cohort;
  if not found or not ops.can_see_training(c.business_unit_id) then perform core.raise_error('NOT_FOUND', 'Cohort not found.'); end if;
  return query
    select g.id, g.reference, cu.full_name, k.held, k.attended, k.excused, k.pct, k.min_pct, k.needs_assessment, k.assessment_passed, k.eligible, k.reason,
      x.id, x.number, x.status
    from ops.registrations g
    join crm.customers cu on cu.id = g.customer_id
    cross join lateral ops.completion_of(g.id) k
    left join ops.certificates x on x.registration_id = g.id
    where g.cohort_id = c.id and g.status = 'confirmed'
    order by cu.full_name, g.reference;
end $$;

-- ---------------------------------------------------------------- access
alter table ops.cohort_sessions enable row level security;
alter table ops.attendance enable row level security;
alter table ops.certificates enable row level security;
alter table ops.certificate_status_history enable row level security;
revoke all on ops.cohort_sessions, ops.attendance, ops.certificates, ops.certificate_status_history from public, anon, authenticated;
grant select on ops.cohort_sessions, ops.attendance, ops.certificates, ops.certificate_status_history to authenticated, service_role;
create policy sessions_staff on ops.cohort_sessions for select to authenticated using (ops.can_see_training(business_unit_id));
create policy attendance_staff on ops.attendance for select to authenticated using (ops.can_see_training(business_unit_id));
create policy certificates_staff on ops.certificates for select to authenticated using (ops.can_see_training(business_unit_id));
create policy certificates_own on ops.certificates for select to authenticated
  using (exists (select 1 from ops.registrations r join crm.customers c on c.id = r.customer_id where r.id = registration_id and c.user_id = auth.uid()));
create policy certificate_history_staff on ops.certificate_status_history for select to authenticated
  using (exists (select 1 from ops.certificates x where x.id = certificate_id and ops.can_see_training(x.business_unit_id)));

revoke execute on function ops.fn_set_completion_rule(uuid, int, boolean), ops.fn_save_session(uuid, uuid, timestamptz, text), ops.fn_delete_session(uuid),
  ops.fn_record_attendance(uuid, jsonb), ops.fn_record_assessment(uuid, boolean), ops.completion_of(uuid), ops.fn_approve_completion(uuid, text),
  ops.fn_certificate_transition(uuid, ops.certificate_status, text), ops.fn_verify_certificate(text), ops.fn_cohort_roster(uuid),
  ops.can_take_attendance(uuid) from public;
grant execute on function ops.fn_set_completion_rule(uuid, int, boolean), ops.fn_save_session(uuid, uuid, timestamptz, text), ops.fn_delete_session(uuid),
  ops.fn_record_attendance(uuid, jsonb), ops.fn_record_assessment(uuid, boolean), ops.fn_approve_completion(uuid, text),
  ops.fn_certificate_transition(uuid, ops.certificate_status, text), ops.fn_cohort_roster(uuid), ops.can_take_attendance(uuid) to authenticated;
grant execute on function ops.fn_verify_certificate(text) to anon, authenticated, service_role;

-- ---------------------------------------------------------------- portal: certificates next to the seat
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
               'cohort', c.name, 'programme', p.title, 'starts_on', c.starts_on, 'ends_on', c.ends_on, 'location', c.location, 'invoice_id', r.invoice_id,
               'certificate', (select x.number from ops.certificates x where x.registration_id = r.id and x.status = 'valid'))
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

insert into ntf.rules (event_type, category, priority, audience, permission_key, title, body, deep_link) values
  ('training.certificate.issued', 'training', 'high', 'customer', null, 'Your certificate is ready. {unit}.', 'Certificate {reference}. Open your account to view it.', '/account');
