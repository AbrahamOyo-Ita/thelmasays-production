-- HHV-001..005: HerHaven programmes on the shared programme engine (D-036). People apply instead of registering;
-- a person decides; approval and payment stay separate; mentorship has manual matching with a reason.

insert into core.permissions (key, description, sensitive) values ('herhaven.manage', 'Review HerHaven applications and match mentors', false);
insert into core.role_permissions (role_id, permission_key)
select r.id, 'herhaven.manage' from core.roles r where r.key in ('owner', 'general_manager', 'unit_manager');

create or replace function ops.can_see_herhaven(p_unit uuid) returns boolean
language sql stable security definer set search_path = '' as $$ select core.auth_has_permission('herhaven.manage', p_unit) $$;
grant execute on function ops.can_see_herhaven(uuid) to authenticated, service_role;

-- ---------------------------------------------------------------- training and HerHaven stay apart
-- The public training list shows training only; cohorts of other kinds take applications, never direct registration.
create or replace function ops.fn_public_cohorts() returns table (
  cohort_id uuid, programme_slug text, programme_title text, programme_summary text, cohort_name text, starts_on date, ends_on date,
  schedule text, location text, fee_kobo bigint, currency char(3), seats_left int, closes_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select c.id, p.slug, p.title, p.summary, c.name, c.starts_on, c.ends_on, c.schedule, c.location, c.fee_kobo, c.currency,
         greatest(c.capacity - ops.seats_taken(c.id), 0), c.registration_closes_at
  from ops.cohorts c join ops.programmes p on p.id = c.programme_id
  join core.business_units u on u.id = c.business_unit_id and u.status = 'active'
  where p.status = 'published' and c.status = 'open' and p.kind = 'training'
    and c.starts_on >= (now() at time zone 'Africa/Lagos')::date
    and (c.registration_closes_at is null or c.registration_closes_at > now())
  order by c.starts_on, p.title
$$;

create or replace function ops.tg_registration_training_only() returns trigger
language plpgsql set search_path = '' as $$
begin
  if exists (select 1 from ops.cohorts c join ops.programmes p on p.id = c.programme_id where c.id = new.cohort_id and p.kind <> 'training') then
    raise exception using message = 'VALIDATION_FAILED', detail = 'This programme takes applications. Apply instead.', errcode = 'P0001';
  end if;
  return new;
end $$;
create trigger registrations_training_only before insert on ops.registrations
  for each row execute function ops.tg_registration_training_only();

-- ---------------------------------------------------------------- application form (HHV-002)
-- A fixed set of field types, stored with the programme. Answers keep the label they were given under.
alter table ops.programmes add column application_form jsonb not null default '[]' check (jsonb_typeof(application_form) = 'array');

create or replace function ops.fn_set_application_form(p_programme uuid, p_fields jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare
  p ops.programmes;
  f jsonb;
  v_ids text[] := '{}';
begin
  select * into p from ops.programmes where id = p_programme for update;
  if not found then perform core.raise_error('NOT_FOUND', 'Programme not found.'); end if;
  perform core.require_permission('herhaven.manage', p.business_unit_id);
  if p.kind = 'training' then perform core.raise_error('VALIDATION_FAILED', 'Training programmes take registrations, not applications.'); end if;
  if jsonb_typeof(p_fields) <> 'array' or jsonb_array_length(p_fields) > 12 then
    perform core.raise_error('VALIDATION_FAILED', 'Use up to 12 questions.');
  end if;
  if (select count(*) from jsonb_array_elements(p_fields) x where x ->> 'kind' = 'file') > 2 then
    perform core.raise_error('VALIDATION_FAILED', 'Ask for at most 2 files.');
  end if;
  for f in select * from jsonb_array_elements(p_fields) loop
    if not (f ->> 'id' ~ '^[a-z][a-z0-9_]{0,39}$') or (f ->> 'id') = any (v_ids) then
      perform core.raise_error('VALIDATION_FAILED', 'Each question needs its own short id.');
    end if;
    v_ids := v_ids || (f ->> 'id');
    if char_length(btrim(coalesce(f ->> 'label', ''))) not between 2 and 120 then
      perform core.raise_error('VALIDATION_FAILED', 'Each question needs a label of 2 to 120 characters.');
    end if;
    if coalesce(f ->> 'kind', '') not in ('text', 'long_text', 'choice', 'date', 'file') then
      perform core.raise_error('VALIDATION_FAILED', 'Question types are text, long text, choice, date or file.');
    end if;
    if f ->> 'kind' = 'choice' and (jsonb_typeof(f -> 'options') <> 'array' or jsonb_array_length(f -> 'options') not between 2 and 12
        or exists (select 1 from jsonb_array_elements_text(f -> 'options') o where char_length(btrim(o)) not between 1 and 80)) then
      perform core.raise_error('VALIDATION_FAILED', 'A choice question needs 2 to 12 options.');
    end if;
    if char_length(coalesce(f ->> 'help', '')) > 200 then perform core.raise_error('VALIDATION_FAILED', 'Keep help text under 200 characters.'); end if;
  end loop;
  update ops.programmes set application_form = (
    select coalesce(jsonb_agg(jsonb_build_object('id', x ->> 'id', 'label', btrim(x ->> 'label'), 'kind', x ->> 'kind',
      'required', coalesce((x ->> 'required')::boolean, false), 'help', coalesce(x ->> 'help', ''),
      'options', case when x ->> 'kind' = 'choice' then x -> 'options' else '[]'::jsonb end) order by n), '[]')
    from jsonb_array_elements(p_fields) with ordinality t(x, n))
  where id = p.id;
  perform audit.fn_log('programme.form_saved', 'programme', p.id, p.business_unit_id, jsonb_build_object('questions', jsonb_array_length(p_fields)));
end $$;

-- ---------------------------------------------------------------- applications (HHV-003, HHV-004)
create type ops.application_status as enum ('submitted', 'under_review', 'accepted', 'waitlisted', 'declined', 'withdrawn');

create table ops.applications (
  id uuid primary key default core.uuid_v7(),
  reference text not null unique check (reference ~ '^[A-Z]{2,3}-[2-9A-Z]{5}$'),
  cohort_id uuid not null references ops.cohorts (id),
  programme_id uuid not null references ops.programmes (id),
  business_unit_id uuid not null references core.business_units (id),
  customer_id uuid not null references crm.customers (id),
  email text not null,
  status ops.application_status not null default 'submitted',
  answers jsonb not null default '[]' check (jsonb_typeof(answers) = 'array'),
  decision_note text check (decision_note is null or char_length(decision_note) <= 1000),
  invoice_id uuid unique references fin.invoices (id),
  idempotency_key uuid unique,
  decided_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index applications_cohort_idx on ops.applications (cohort_id, status, created_at);
create index applications_unit_idx on ops.applications (business_unit_id, status, created_at desc);
create trigger applications_updated before update on ops.applications for each row execute function core.tg_set_updated_at();

create table ops.application_transitions (
  from_status ops.application_status not null,
  to_status ops.application_status not null,
  primary key (from_status, to_status)
);
insert into ops.application_transitions values
  ('submitted', 'under_review'), ('submitted', 'accepted'), ('submitted', 'waitlisted'), ('submitted', 'declined'), ('submitted', 'withdrawn'),
  ('under_review', 'accepted'), ('under_review', 'waitlisted'), ('under_review', 'declined'), ('under_review', 'withdrawn'),
  ('waitlisted', 'accepted'), ('waitlisted', 'declined'), ('waitlisted', 'withdrawn'),
  ('accepted', 'withdrawn');

create table ops.application_status_history (
  id uuid primary key default core.uuid_v7(),
  application_id uuid not null references ops.applications (id),
  from_status ops.application_status,
  to_status ops.application_status not null,
  note text,
  actor_id uuid,
  created_at timestamptz not null default now()
);
create trigger application_status_audit after insert on ops.application_status_history
  for each row execute function audit.tg_status_history('application', 'application', 'application_id', 'ops.applications');

-- Seats taken by accepted people (paid or not: payment is separate, HHV-004).
create or replace function ops.accepted_count(p_cohort uuid) returns int
language sql stable security definer set search_path = '' as $$
  select count(*)::int from ops.applications where cohort_id = p_cohort and status = 'accepted'
$$;

-- Public apply (service role from the route handler). Answers are checked against the programme's form here.
create or replace function ops.fn_apply(p_cohort uuid, p_full_name text, p_email text, p_phone_e164 text, p_answers jsonb, p_idempotency_key uuid)
returns table (application_id uuid, reference text, created boolean)
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare
  c ops.cohorts;
  p ops.programmes;
  f jsonb;
  a jsonb;
  v_email text := lower(nullif(btrim(p_email), ''));
  v_clean jsonb := '[]';
  v_customer uuid;
  v_prefix text;
  v_ref text;
  v_id uuid;
begin
  if p_idempotency_key is not null then
    perform pg_advisory_xact_lock(hashtextextended('apply:' || p_idempotency_key::text, 0));
    select a2.id, a2.reference into v_id, v_ref from ops.applications a2 where a2.idempotency_key = p_idempotency_key;
    if v_id is not null then return query select v_id, v_ref, false; return; end if;
  end if;
  select * into c from ops.cohorts where id = p_cohort for update;
  select * into p from ops.programmes where id = c.programme_id;
  if c.id is null or p.kind = 'training' or p.status <> 'published' or c.status <> 'open' then
    perform core.raise_error('NOT_FOUND', 'This programme is not taking applications.');
  end if;
  if c.registration_closes_at is not null and c.registration_closes_at <= now() then
    perform core.raise_error('VALIDATION_FAILED', 'Applications for this programme have closed.');
  end if;
  if v_email is null or v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then perform core.raise_error('VALIDATION_FAILED', 'Enter a valid email.'); end if;
  if char_length(btrim(coalesce(p_full_name, ''))) not between 2 and 120 then perform core.raise_error('VALIDATION_FAILED', 'Enter your name.'); end if;
  if exists (select 1 from ops.applications x where x.cohort_id = c.id and x.email = v_email and x.status not in ('declined', 'withdrawn')) then
    perform core.raise_error('DUPLICATE_APPLICATION', 'You have already applied with this email.');
  end if;
  -- Answers: only the form's questions, required ones present, values of the right shape.
  for f in select * from jsonb_array_elements(p.application_form) loop
    select x into a from jsonb_array_elements(coalesce(p_answers, '[]')) x where x ->> 'id' = f ->> 'id' limit 1;
    if a is null or btrim(coalesce(a ->> 'value', '')) = '' then
      if (f ->> 'required')::boolean then perform core.raise_error('VALIDATION_FAILED', format('Answer: %s', f ->> 'label')); end if;
      continue;
    end if;
    if (f ->> 'kind' in ('text') and char_length(a ->> 'value') > 300)
       or (f ->> 'kind' = 'long_text' and char_length(a ->> 'value') > 3000)
       or (f ->> 'kind' = 'choice' and not (f -> 'options') ? (a ->> 'value'))
       or (f ->> 'kind' = 'date' and (a ->> 'value') !~ '^\d{4}-\d{2}-\d{2}$')
       or (f ->> 'kind' = 'file' and (a ->> 'value') !~ '^applications/[0-9a-f-]{36}/[a-z0-9_]{1,40}\.(jpg|png|webp|pdf)$') then
      perform core.raise_error('VALIDATION_FAILED', format('Check your answer to: %s', f ->> 'label'));
    end if;
    v_clean := v_clean || jsonb_build_array(jsonb_build_object('id', f ->> 'id', 'label', f ->> 'label', 'kind', f ->> 'kind', 'value', btrim(a ->> 'value')));
  end loop;

  v_customer := crm.fn_customer_for_intake(p_full_name, v_email, p_phone_e164);
  select reference_prefix into v_prefix from core.business_units where id = c.business_unit_id;
  for attempt in 1 .. 8 loop
    v_ref := v_prefix || '-' || core.random_code(5);
    begin
      insert into ops.applications (reference, cohort_id, programme_id, business_unit_id, customer_id, email, answers, idempotency_key)
      values (v_ref, c.id, p.id, c.business_unit_id, v_customer, v_email, v_clean, p_idempotency_key) returning id into v_id;
      exit;
    exception when unique_violation then
      if attempt = 8 then raise; end if;
    end;
  end loop;
  insert into ops.application_status_history (application_id, from_status, to_status, actor_id) values (v_id, null, 'submitted', auth.uid());
  perform core.fn_emit_event('herhaven.application.submitted', 'application', v_id, c.business_unit_id,
    jsonb_build_object('reference', v_ref, 'cohort_id', c.id, 'customer_id', v_customer));
  return query select v_id, v_ref, true;
end $$;

-- The only way an application changes status. Accepting checks seats under a lock; billing happens next, as the system.
create or replace function ops.fn_application_transition(p_id uuid, p_to ops.application_status, p_note text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare
  x ops.applications;
  c ops.cohorts;
  v_customer_side boolean := false;
begin
  select * into x from ops.applications where id = p_id for update;
  if not found then perform core.raise_error('NOT_FOUND', 'Application not found.'); end if;
  -- Applicants may withdraw their own; everything else is staff.
  if p_to = 'withdrawn' and x.customer_id in (select crm.my_customer_ids()) then
    v_customer_side := true;
  else
    perform core.require_permission('herhaven.manage', x.business_unit_id);
  end if;
  if not exists (select 1 from ops.application_transitions t where t.from_status = x.status and t.to_status = p_to) then
    perform core.raise_error('INVALID_TRANSITION', format('An application cannot go from %s to %s.', x.status, p_to));
  end if;
  if p_to = 'withdrawn' and x.invoice_id is not null and (select outstanding_kobo from fin.invoice_balance where invoice_id = x.invoice_id) < (select total_kobo from fin.invoice_balance where invoice_id = x.invoice_id) then
    perform core.raise_error('VALIDATION_FAILED', 'This place is already paid for. Ask us about a refund instead.');
  end if;
  if p_to = 'accepted' then
    select * into c from ops.cohorts where id = x.cohort_id for update;
    if ops.accepted_count(c.id) >= c.capacity then
      perform core.raise_error('VALIDATION_FAILED', 'Every place is taken. Waitlist this person, or add places to the cohort first.');
    end if;
  end if;
  update ops.applications set status = p_to, decided_at = case when p_to in ('accepted', 'waitlisted', 'declined') then now() else decided_at end,
    decision_note = coalesce(nullif(btrim(p_note), ''), decision_note)
  where id = x.id;
  insert into ops.application_status_history (application_id, from_status, to_status, note, actor_id)
  values (x.id, x.status, p_to, case when v_customer_side then null else nullif(btrim(p_note), '') end, auth.uid());
  perform core.fn_emit_event('herhaven.application.' || p_to::text, 'application', x.id, x.business_unit_id,
    jsonb_build_object('reference', x.reference, 'cohort_id', x.cohort_id, 'customer_id', x.customer_id));
end $$;

-- System step after a withdrawal: void the unpaid invoice through the billing function, so nobody pays for nothing.
create or replace function ops.fn_void_withdrawn_invoices() returns int
language plpgsql security definer set search_path = '' as $$
declare
  v_invoice uuid;
  v_count int := 0;
begin
  for v_invoice in
    select a.invoice_id from ops.applications a join fin.invoices i on i.id = a.invoice_id
    where a.status = 'withdrawn' and i.status = 'issued' and not exists (select 1 from fin.payment_allocations pa where pa.invoice_id = i.id)
  loop
    perform fin.fn_void_invoice(v_invoice, 'Application withdrawn');
    v_count := v_count + 1;
  end loop;
  return v_count;
end $$;

-- System step after acceptance (and the cron retry): the fee comes from the cohort, never from a person (principle 2).
create or replace function ops.fn_bill_application(p_id uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  x ops.applications;
  c ops.cohorts;
  v_order uuid;
  v_invoice uuid;
begin
  select * into x from ops.applications where id = p_id for update;
  if not found then perform core.raise_error('NOT_FOUND', 'Application not found.'); end if;
  if x.status <> 'accepted' or x.invoice_id is not null then return x.invoice_id; end if;
  select * into c from ops.cohorts where id = x.cohort_id;
  if c.fee_kobo = 0 then return null; end if;
  v_order := fin.fn_create_order(c.business_unit_id, x.customer_id, 'HerHaven: ' || c.name, 'herhaven_application', x.id, c.currency);
  v_invoice := fin.fn_issue_invoice(v_order, 'full', c.fee_kobo, now() + interval '7 days');
  update ops.applications set invoice_id = v_invoice where id = x.id;
  return v_invoice;
end $$;

create or replace function ops.fn_unbilled_applications() returns setof uuid
language sql stable security definer set search_path = '' as $$
  select a.id from ops.applications a join ops.cohorts c on c.id = a.cohort_id
  where a.status = 'accepted' and a.invoice_id is null and c.fee_kobo > 0 order by a.decided_at limit 100
$$;

-- HHV-004 for reviewers: paid or not, without amounts, so people without finance.read can see "awaiting payment".
create or replace function ops.application_paid(p_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select case when a.invoice_id is null then null else b.outstanding_kobo <= 0 end
  from ops.applications a left join fin.invoice_balance b on b.invoice_id = a.invoice_id
  where a.id = p_id and (ops.can_see_herhaven(a.business_unit_id) or a.customer_id in (select crm.my_customer_ids()))
$$;
revoke execute on function ops.application_paid(uuid) from public;
grant execute on function ops.application_paid(uuid) to authenticated, service_role;

-- ---------------------------------------------------------------- mentors (HHV-005)
create table ops.mentors (
  id uuid primary key default core.uuid_v7(),
  business_unit_id uuid not null references core.business_units (id),
  full_name text not null check (char_length(btrim(full_name)) between 2 and 120),
  focus text not null default '' check (char_length(focus) <= 200),
  active boolean not null default true,
  created_by uuid references auth.users (id),
  created_at timestamptz not null default now()
);

create table ops.mentor_matches (
  id uuid primary key default core.uuid_v7(),
  application_id uuid not null references ops.applications (id),
  mentor_id uuid not null references ops.mentors (id),
  business_unit_id uuid not null references core.business_units (id),
  reason text not null check (char_length(btrim(reason)) between 10 and 500),
  matched_by uuid references auth.users (id),
  created_at timestamptz not null default now(),
  ended_at timestamptz
);
create unique index mentor_matches_one_active on ops.mentor_matches (application_id) where ended_at is null;

create or replace function ops.fn_save_mentor(p_id uuid, p_unit uuid, p_name text, p_focus text, p_active boolean) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_unit uuid := coalesce((select business_unit_id from ops.mentors where id = p_id), p_unit);
  v_id uuid;
begin
  perform core.require_permission('herhaven.manage', v_unit);
  if char_length(btrim(coalesce(p_name, ''))) < 2 then perform core.raise_error('VALIDATION_FAILED', 'Enter the mentor''s name.'); end if;
  if p_id is null then
    insert into ops.mentors (business_unit_id, full_name, focus, created_by) values (v_unit, btrim(p_name), btrim(coalesce(p_focus, '')), auth.uid()) returning id into v_id;
  else
    update ops.mentors set full_name = btrim(p_name), focus = btrim(coalesce(p_focus, '')), active = coalesce(p_active, true) where id = p_id returning id into v_id;
  end if;
  return v_id;
end $$;

create or replace function ops.fn_match_mentor(p_application uuid, p_mentor uuid, p_reason text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  x ops.applications;
  m ops.mentors;
  v_id uuid;
begin
  select * into x from ops.applications where id = p_application for update;
  if not found then perform core.raise_error('NOT_FOUND', 'Application not found.'); end if;
  perform core.require_permission('herhaven.manage', x.business_unit_id);
  if (select kind from ops.programmes where id = x.programme_id) <> 'mentorship' then
    perform core.raise_error('VALIDATION_FAILED', 'Mentors are matched on mentorship programmes only.');
  end if;
  if x.status <> 'accepted' then perform core.raise_error('VALIDATION_FAILED', 'Accept the application before matching a mentor.'); end if;
  select * into m from ops.mentors where id = p_mentor;
  if not found or m.business_unit_id <> x.business_unit_id or not m.active then perform core.raise_error('NOT_FOUND', 'Mentor not found.'); end if;
  if char_length(btrim(coalesce(p_reason, ''))) < 10 then perform core.raise_error('VALIDATION_FAILED', 'Say why this match, in at least 10 characters.'); end if;
  update ops.mentor_matches set ended_at = now() where application_id = x.id and ended_at is null;
  insert into ops.mentor_matches (application_id, mentor_id, business_unit_id, reason, matched_by)
  values (x.id, m.id, x.business_unit_id, btrim(p_reason), auth.uid()) returning id into v_id;
  perform audit.fn_log('mentor.matched', 'application', x.id, x.business_unit_id, jsonb_build_object('mentor_id', m.id));
  perform core.fn_emit_event('herhaven.mentor.matched', 'application', x.id, x.business_unit_id,
    jsonb_build_object('reference', x.reference, 'mentor_id', m.id, 'customer_id', x.customer_id));
  return v_id;
end $$;

-- ---------------------------------------------------------------- public reads
create or replace function ops.fn_public_herhaven() returns table (
  cohort_id uuid, programme_slug text, programme_title text, programme_summary text, kind ops.programme_kind, cohort_name text,
  starts_on date, ends_on date, schedule text, location text, fee_kobo bigint, currency char(3), places_left int, closes_at timestamptz, form jsonb)
language sql stable security definer set search_path = '' as $$
  select c.id, p.slug, p.title, p.summary, p.kind, c.name, c.starts_on, c.ends_on, c.schedule, c.location, c.fee_kobo, c.currency,
         greatest(c.capacity - ops.accepted_count(c.id), 0), c.registration_closes_at, p.application_form
  from ops.cohorts c join ops.programmes p on p.id = c.programme_id
  join core.business_units u on u.id = c.business_unit_id and u.status = 'active'
  where p.status = 'published' and c.status = 'open' and p.kind <> 'training'
    and (c.registration_closes_at is null or c.registration_closes_at > now())
  order by c.starts_on, p.title
$$;

-- ---------------------------------------------------------------- access
alter table ops.applications enable row level security;
alter table ops.application_transitions enable row level security;
alter table ops.application_status_history enable row level security;
alter table ops.mentors enable row level security;
alter table ops.mentor_matches enable row level security;
revoke all on ops.applications, ops.application_transitions, ops.application_status_history, ops.mentors, ops.mentor_matches from public, anon, authenticated;
grant select on ops.applications, ops.application_transitions, ops.application_status_history, ops.mentors, ops.mentor_matches to authenticated, service_role;
create policy applications_staff on ops.applications for select to authenticated using (ops.can_see_herhaven(business_unit_id));
create policy applications_own on ops.applications for select to authenticated
  using (exists (select 1 from crm.customers c where c.id = customer_id and c.user_id = auth.uid()));
create policy application_transitions_read on ops.application_transitions for select to authenticated using (true);
create policy application_history_staff on ops.application_status_history for select to authenticated
  using (exists (select 1 from ops.applications a where a.id = application_id and ops.can_see_herhaven(a.business_unit_id)));
create policy mentors_staff on ops.mentors for select to authenticated using (ops.can_see_herhaven(business_unit_id));
create policy mentor_matches_staff on ops.mentor_matches for select to authenticated using (ops.can_see_herhaven(business_unit_id));
-- Reviewers need the applicant's name and contact: a separate policy, same pattern as training (D-036).
create or replace function ops.auth_can_read_applicant(p_customer uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from ops.applications a where a.customer_id = p_customer and ops.can_see_herhaven(a.business_unit_id))
$$;
grant execute on function ops.auth_can_read_applicant(uuid) to authenticated, service_role;
create policy customers_read_applicants on crm.customers for select to authenticated using (ops.auth_can_read_applicant(id));
-- HerHaven managers see programmes and cohorts of their business even without training permissions.
create policy programmes_herhaven on ops.programmes for select to authenticated using (ops.can_see_herhaven(business_unit_id));
create policy cohorts_herhaven on ops.cohorts for select to authenticated using (ops.can_see_herhaven(business_unit_id));

revoke execute on function ops.fn_set_application_form(uuid, jsonb), ops.fn_apply(uuid, text, text, text, jsonb, uuid),
  ops.fn_application_transition(uuid, ops.application_status, text), ops.fn_bill_application(uuid), ops.fn_unbilled_applications(), ops.fn_void_withdrawn_invoices(),
  ops.fn_save_mentor(uuid, uuid, text, text, boolean), ops.fn_match_mentor(uuid, uuid, text), ops.accepted_count(uuid), ops.fn_public_herhaven() from public;
grant execute on function ops.fn_set_application_form(uuid, jsonb), ops.fn_application_transition(uuid, ops.application_status, text),
  ops.fn_save_mentor(uuid, uuid, text, text, boolean), ops.fn_match_mentor(uuid, uuid, text), ops.accepted_count(uuid) to authenticated;
grant execute on function ops.fn_apply(uuid, text, text, text, jsonb, uuid), ops.fn_bill_application(uuid), ops.fn_unbilled_applications(),
  ops.fn_void_withdrawn_invoices(), ops.accepted_count(uuid) to service_role;
grant execute on function ops.fn_public_herhaven() to anon, authenticated, service_role;

-- ---------------------------------------------------------------- portal: applications next to everything else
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
    'applications', coalesce((
      select jsonb_agg(jsonb_build_object('reference', a.reference, 'status', a.status, 'programme', p.title, 'kind', p.kind, 'cohort', c.name,
               'starts_on', c.starts_on, 'paid', case when a.invoice_id is null then null else (select b.outstanding_kobo <= 0 from fin.invoice_balance b where b.invoice_id = a.invoice_id) end,
               'created_at', a.created_at)
             order by a.created_at desc)
      from ops.applications a join ops.cohorts c on c.id = a.cohort_id join ops.programmes p on p.id = a.programme_id
      where a.customer_id = any (v_ids)), '[]'),
    'invoices', coalesce((
      select jsonb_agg(jsonb_build_object('id', i.id, 'number', i.number, 'unit', u.name, 'description', o.description,
               'total_kobo', b.total_kobo::text, 'outstanding_kobo', b.outstanding_kobo::text, 'payment_status', b.payment_status, 'issued_at', i.issued_at)
             order by i.issued_at desc)
      from fin.invoices i join fin.invoice_balance b on b.invoice_id = i.id join fin.billable_orders o on o.id = i.order_id
      join core.business_units u on u.id = i.business_unit_id
      where i.customer_id = any (v_ids) and i.status = 'issued'), '[]'));
end $$;

-- Withdraw from the portal, by reference.
create or replace function ops.fn_withdraw_my_application(p_reference text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
begin
  if crm.my_verified_email() is null then perform core.raise_error('FORBIDDEN', 'Confirm your email first.'); end if;
  select id into v_id from ops.applications where reference = upper(btrim(p_reference)) and customer_id in (select crm.my_customer_ids());
  if v_id is null then perform core.raise_error('NOT_FOUND', 'Application not found.'); end if;
  perform ops.fn_application_transition(v_id, 'withdrawn', null);
end $$;
revoke execute on function ops.fn_withdraw_my_application(text) from public;
grant execute on function ops.fn_withdraw_my_application(text) to authenticated;

insert into ntf.rules (event_type, category, priority, audience, permission_key, title, body, deep_link) values
  ('herhaven.application.submitted', 'herhaven', 'normal', 'permission', 'herhaven.manage', 'New application. {unit}.', 'Reference {reference}.', '/admin/herhaven'),
  ('herhaven.application.withdrawn', 'herhaven', 'low', 'permission', 'herhaven.manage', 'Application withdrawn. {unit}.', 'Reference {reference}.', '/admin/herhaven'),
  ('herhaven.application.accepted', 'herhaven', 'high', 'customer', null, 'You are accepted. {unit}.', 'Reference {reference}. Open your account for next steps.', '/account'),
  ('herhaven.application.waitlisted', 'herhaven', 'normal', 'customer', null, 'You are on the waitlist. {unit}.', 'Reference {reference}.', '/account'),
  ('herhaven.application.declined', 'herhaven', 'normal', 'customer', null, 'An update on your application. {unit}.', 'Reference {reference}.', '/account'),
  ('herhaven.mentor.matched', 'herhaven', 'high', 'customer', null, 'Your mentor is chosen. {unit}.', 'Reference {reference}. We will introduce you by email.', '/account');
