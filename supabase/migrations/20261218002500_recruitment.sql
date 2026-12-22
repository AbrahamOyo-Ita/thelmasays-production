-- REC-001..REC-209 (D-050): Recruitment Academy. Employers, vacancies, candidates with versioned private CVs,
-- applications through a fixed pipeline, interviews, placements, and candidate shares. Privacy first: an employer
-- sees a candidate only through a live share that a recruitment manager approved, for that employer.

create schema if not exists rec;
grant usage on schema rec to anon, authenticated, service_role;

insert into core.permissions (key, description, sensitive) values
  ('recruitment.vacancy.publish', 'Publish, close and archive vacancies; verify employers', false);
insert into core.role_permissions (role_id, permission_key)
select r.id, 'recruitment.vacancy.publish' from core.roles r where r.key in ('owner', 'recruitment_manager');

create or replace function rec.unit() returns uuid language sql stable security definer set search_path = '' as $$
  select id from core.business_units where slug = 'recruitment'
$$;
create or replace function rec.can(p_key text) returns boolean language sql stable security definer set search_path = '' as $$
  select core.auth_has_permission(p_key, rec.unit())
$$;
create or replace function rec.require(p_key text) returns void language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null or not rec.can(p_key) then perform core.raise_error('FORBIDDEN'); end if;
end $$;

-- ---------------------------------------------------------------- employers (REC-001, REC-002)
create type rec.employer_status as enum ('pending', 'under_review', 'verified', 'rejected', 'suspended');

create table rec.employers (
  id uuid primary key default core.uuid_v7(),
  reference text not null unique check (reference ~ '^EM-[2-9A-Z]{5}$'),
  business_unit_id uuid not null references core.business_units (id),
  organisation text not null check (char_length(btrim(organisation)) between 2 and 160),
  contact_name text not null check (char_length(btrim(contact_name)) between 2 and 120),
  email text not null unique check (email = lower(btrim(email)) and email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  phone_e164 text check (phone_e164 ~ '^\+[1-9][0-9]{7,14}$'),
  industry text not null default '' check (char_length(industry) <= 80),
  location text not null default '' check (char_length(location) <= 120),
  cac_number text check (cac_number is null or cac_number ~ '^[A-Za-z0-9 -]{3,20}$'),
  status rec.employer_status not null default 'pending',
  user_id uuid references auth.users (id),
  idempotency_key uuid unique,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger employers_updated before update on rec.employers for each row execute function core.tg_set_updated_at();

create table rec.employer_transitions (from_status rec.employer_status, to_status rec.employer_status, primary key (from_status, to_status));
insert into rec.employer_transitions values
  ('pending', 'under_review'), ('pending', 'verified'), ('pending', 'rejected'), ('under_review', 'verified'), ('under_review', 'rejected'),
  ('verified', 'suspended'), ('suspended', 'verified'), ('rejected', 'under_review');

create table rec.employer_status_history (
  id uuid primary key default core.uuid_v7(),
  employer_id uuid not null references rec.employers (id),
  from_status rec.employer_status, to_status rec.employer_status not null, note text, actor_id uuid,
  created_at timestamptz not null default now()
);
create trigger employer_status_audit after insert on rec.employer_status_history
  for each row execute function audit.tg_status_history('employer', 'employer', 'employer_id', 'rec.employers');

create or replace function rec.fn_employer_transition(p_id uuid, p_to rec.employer_status, p_note text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare
  e rec.employers;
begin
  perform rec.require('recruitment.vacancy.publish');
  select * into e from rec.employers where id = p_id for update;
  if not found then perform core.raise_error('NOT_FOUND', 'Employer not found.'); end if;
  if not exists (select 1 from rec.employer_transitions where from_status = e.status and to_status = p_to) then
    perform core.raise_error('INVALID_TRANSITION', format('An employer cannot go from %s to %s.', e.status, p_to));
  end if;
  if p_to in ('rejected', 'suspended') and char_length(btrim(coalesce(p_note, ''))) < 5 then
    perform core.raise_error('VALIDATION_FAILED', 'Give a reason.');
  end if;
  update rec.employers set status = p_to where id = e.id;
  insert into rec.employer_status_history (employer_id, from_status, to_status, note, actor_id) values (e.id, e.status, p_to, nullif(btrim(p_note), ''), auth.uid());
  perform core.fn_emit_event('recruitment.employer.' || p_to::text, 'employer', e.id, e.business_unit_id, jsonb_build_object('reference', e.reference));
end $$;

-- Public sign-up (service role). Answers the same whether or not the email is known; returns a reference only when new.
create or replace function rec.fn_register_employer(p_organisation text, p_contact text, p_email text, p_phone text, p_industry text, p_location text,
  p_cac text, p_idempotency_key uuid) returns table (reference text, created boolean)
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare
  v_email text := lower(btrim(coalesce(p_email, '')));
  v_ref text;
  v_id uuid;
begin
  perform pg_advisory_xact_lock(hashtextextended('employer:' || v_email, 0));
  if exists (select 1 from rec.employers e where e.idempotency_key = p_idempotency_key) then
    return query select e.reference, false from rec.employers e where e.idempotency_key = p_idempotency_key; return;
  end if;
  if exists (select 1 from rec.employers e where e.email = v_email) then
    return query select null::text, false; return;
  end if;
  loop
    v_ref := 'EM-' || core.random_code(5);
    exit when not exists (select 1 from rec.employers e where e.reference = v_ref);
  end loop;
  insert into rec.employers (reference, business_unit_id, organisation, contact_name, email, phone_e164, industry, location, cac_number, idempotency_key)
  values (v_ref, rec.unit(), btrim(p_organisation), btrim(p_contact), v_email, nullif(p_phone, ''), btrim(coalesce(p_industry, '')), btrim(coalesce(p_location, '')),
    nullif(btrim(coalesce(p_cac, '')), ''), p_idempotency_key)
  returning id into v_id;
  insert into rec.employer_status_history (employer_id, from_status, to_status) values (v_id, null, 'pending');
  perform core.fn_emit_event('recruitment.employer.submitted', 'employer', v_id, rec.unit(), jsonb_build_object('reference', v_ref));
  return query select v_ref, true;
end $$;

-- ---------------------------------------------------------------- vacancies (REC-201, REC-202)
create type rec.vacancy_status as enum ('draft', 'under_review', 'published', 'closed', 'filled', 'archived');
create type rec.work_mode as enum ('on_site', 'hybrid', 'remote');

create table rec.vacancies (
  id uuid primary key default core.uuid_v7(),
  business_unit_id uuid not null references core.business_units (id),
  employer_id uuid references rec.employers (id),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) between 3 and 90),
  title text not null check (char_length(btrim(title)) between 3 and 120),
  location text not null check (char_length(btrim(location)) between 2 and 120),
  work_mode rec.work_mode not null default 'on_site',
  employment_type text not null default 'full_time' check (employment_type in ('full_time', 'part_time', 'contract', 'temporary', 'internship')),
  salary_min_kobo bigint check (salary_min_kobo is null or salary_min_kobo > 0),
  salary_max_kobo bigint check (salary_max_kobo is null or salary_max_kobo > 0),
  salary_period text not null default 'month' check (salary_period in ('month', 'year')),
  currency char(3) not null default 'NGN',
  summary text not null default '' check (char_length(summary) <= 300),
  description text not null default '' check (char_length(description) <= 20000),
  closes_at timestamptz,
  show_employer boolean not null default false,
  allow_reapply boolean not null default false,
  status rec.vacancy_status not null default 'draft',
  published_at timestamptz,
  created_by uuid references auth.users (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (salary_min_kobo is null or salary_max_kobo is null or salary_max_kobo >= salary_min_kobo)
);
create index vacancies_public_idx on rec.vacancies (status, published_at desc);
create trigger vacancies_updated before update on rec.vacancies for each row execute function core.tg_set_updated_at();

create table rec.vacancy_transitions (from_status rec.vacancy_status, to_status rec.vacancy_status, primary key (from_status, to_status));
insert into rec.vacancy_transitions values
  ('draft', 'under_review'), ('under_review', 'draft'), ('draft', 'published'), ('under_review', 'published'),
  ('published', 'closed'), ('closed', 'published'), ('published', 'filled'), ('closed', 'filled'),
  ('draft', 'archived'), ('closed', 'archived'), ('filled', 'archived');

create table rec.vacancy_status_history (
  id uuid primary key default core.uuid_v7(),
  vacancy_id uuid not null references rec.vacancies (id),
  from_status rec.vacancy_status, to_status rec.vacancy_status not null, actor_id uuid,
  created_at timestamptz not null default now()
);
create trigger vacancy_status_audit after insert on rec.vacancy_status_history
  for each row execute function audit.tg_status_history('vacancy', 'vacancy', 'vacancy_id', 'rec.vacancies');

create or replace function rec.fn_save_vacancy(p_id uuid, p_employer uuid, p_slug text, p_title text, p_location text, p_work_mode rec.work_mode,
  p_employment_type text, p_salary_min bigint, p_salary_max bigint, p_salary_period text, p_summary text, p_description text,
  p_closes_at timestamptz, p_show_employer boolean, p_allow_reapply boolean) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v rec.vacancies;
  v_id uuid;
begin
  perform rec.require('recruitment.pipeline.write');
  if p_employer is not null and not exists (select 1 from rec.employers where id = p_employer) then
    perform core.raise_error('VALIDATION_FAILED', 'Choose an employer from the list.');
  end if;
  if p_id is null then
    insert into rec.vacancies (business_unit_id, employer_id, slug, title, location, work_mode, employment_type, salary_min_kobo, salary_max_kobo, salary_period,
      summary, description, closes_at, show_employer, allow_reapply, created_by)
    values (rec.unit(), p_employer, lower(btrim(p_slug)), btrim(p_title), btrim(p_location), p_work_mode, p_employment_type, p_salary_min, p_salary_max, p_salary_period,
      btrim(coalesce(p_summary, '')), coalesce(p_description, ''), p_closes_at, coalesce(p_show_employer, false), coalesce(p_allow_reapply, false), auth.uid())
    returning id into v_id;
    insert into rec.vacancy_status_history (vacancy_id, from_status, to_status, actor_id) values (v_id, null, 'draft', auth.uid());
    return v_id;
  end if;
  select * into v from rec.vacancies where id = p_id for update;
  if not found then perform core.raise_error('NOT_FOUND', 'Vacancy not found.'); end if;
  if v.status not in ('draft', 'under_review') and not rec.can('recruitment.vacancy.publish') then
    perform core.raise_error('FORBIDDEN', 'Only a recruitment manager can change a live vacancy.');
  end if;
  update rec.vacancies set employer_id = p_employer, slug = lower(btrim(p_slug)), title = btrim(p_title), location = btrim(p_location), work_mode = p_work_mode,
    employment_type = p_employment_type, salary_min_kobo = p_salary_min, salary_max_kobo = p_salary_max, salary_period = p_salary_period,
    summary = btrim(coalesce(p_summary, '')), description = coalesce(p_description, ''), closes_at = p_closes_at,
    show_employer = coalesce(p_show_employer, false), allow_reapply = coalesce(p_allow_reapply, false)
  where id = v.id;
  perform audit.fn_log('vacancy.saved', 'vacancy', v.id, v.business_unit_id, '{}');
  return v.id;
exception when unique_violation then
  perform core.raise_error('VALIDATION_FAILED', 'That web address is taken. Choose another.');
  return null;
end $$;

create or replace function rec.fn_vacancy_transition(p_id uuid, p_to rec.vacancy_status) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v rec.vacancies;
begin
  perform rec.require(case when p_to in ('under_review') or (p_to = 'draft') then 'recruitment.pipeline.write' else 'recruitment.vacancy.publish' end);
  select * into v from rec.vacancies where id = p_id for update;
  if not found then perform core.raise_error('NOT_FOUND', 'Vacancy not found.'); end if;
  if not exists (select 1 from rec.vacancy_transitions where from_status = v.status and to_status = p_to) then
    perform core.raise_error('INVALID_TRANSITION', format('A vacancy cannot go from %s to %s.', v.status, p_to));
  end if;
  if p_to in ('under_review', 'published') then
    if char_length(btrim(v.summary)) < 20 then perform core.raise_error('VALIDATION_FAILED', 'Add a summary of at least 20 characters.'); end if;
    if char_length(btrim(v.description)) < 80 then perform core.raise_error('VALIDATION_FAILED', 'Describe the role in a few sentences.'); end if;
  end if;
  if p_to = 'published' and v.closes_at is not null and v.closes_at <= now() then
    perform core.raise_error('VALIDATION_FAILED', 'The closing date has passed. Move it later first.');
  end if;
  if p_to = 'published' and v.employer_id is not null and not exists (select 1 from rec.employers where id = v.employer_id and status = 'verified') then
    perform core.raise_error('VALIDATION_FAILED', 'Verify the employer before publishing their vacancy.');
  end if;
  update rec.vacancies set status = p_to, published_at = case when p_to = 'published' then coalesce(published_at, now()) else published_at end where id = v.id;
  insert into rec.vacancy_status_history (vacancy_id, from_status, to_status, actor_id) values (v.id, v.status, p_to, auth.uid());
  perform core.fn_emit_event('recruitment.vacancy.' || p_to::text, 'vacancy', v.id, v.business_unit_id, jsonb_build_object('slug', v.slug));
end $$;

-- REC-202: public pages never show employer contact details; the organisation name only when allowed and verified.
create or replace function rec.fn_public_vacancies() returns table (slug text, title text, location text, work_mode rec.work_mode, employment_type text,
  salary_min_kobo bigint, salary_max_kobo bigint, salary_period text, currency char(3), summary text, employer text, published_at timestamptz, closes_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select v.slug, v.title, v.location, v.work_mode, v.employment_type, v.salary_min_kobo, v.salary_max_kobo, v.salary_period, v.currency, v.summary,
    case when v.show_employer and e.status = 'verified' then e.organisation end, v.published_at, v.closes_at
  from rec.vacancies v left join rec.employers e on e.id = v.employer_id
  where v.status = 'published' and (v.closes_at is null or v.closes_at > now())
  order by v.published_at desc limit 200
$$;

create or replace function rec.fn_public_vacancy(p_slug text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select to_jsonb(x) from (
    select v.id, v.slug, v.title, v.location, v.work_mode, v.employment_type, v.salary_min_kobo::text as salary_min_kobo, v.salary_max_kobo::text as salary_max_kobo,
      v.salary_period, v.currency, v.summary, v.description, case when v.show_employer and e.status = 'verified' then e.organisation end as employer,
      v.published_at, v.closes_at, v.updated_at, (v.status = 'published' and (v.closes_at is null or v.closes_at > now())) as open
    from rec.vacancies v left join rec.employers e on e.id = v.employer_id
    where v.slug = lower(btrim(p_slug)) and v.status in ('published', 'closed', 'filled')) x
$$;

-- ---------------------------------------------------------------- candidates and CVs (REC-101, REC-103, REC-104)
create table rec.candidates (
  id uuid primary key default core.uuid_v7(),
  business_unit_id uuid not null references core.business_units (id),
  customer_id uuid not null unique references crm.customers (id),
  email text not null unique check (email = lower(btrim(email))),
  full_name text not null check (char_length(btrim(full_name)) between 2 and 120),
  phone_e164 text check (phone_e164 ~ '^\+[1-9][0-9]{7,14}$'),
  location text not null default '' check (char_length(location) <= 120),
  last_activity_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger candidates_updated before update on rec.candidates for each row execute function core.tg_set_updated_at();

create table rec.cv_files (
  id uuid primary key default core.uuid_v7(),
  candidate_id uuid not null references rec.candidates (id),
  version int not null check (version > 0),
  path text not null unique check (path ~ '^cvs/[0-9a-f-]{36}\.(pdf|docx)$'),
  sha256 bytea not null check (octet_length(sha256) = 32),
  content_type text not null check (content_type in ('application/pdf', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document')),
  size_bytes int not null check (size_bytes between 1 and 5242880),
  created_at timestamptz not null default now(),
  unique (candidate_id, version)
);

-- ---------------------------------------------------------------- applications (REC-105, REC-106, REC-203, REC-205, REC-209)
create type rec.application_stage as enum ('submitted', 'screening', 'shortlisted', 'interview', 'offer', 'placed', 'rejected', 'withdrawn');

create table rec.applications (
  id uuid primary key default core.uuid_v7(),
  reference text not null unique check (reference ~ '^JA-[2-9A-Z]{5}$'),
  business_unit_id uuid not null references core.business_units (id),
  vacancy_id uuid not null references rec.vacancies (id),
  candidate_id uuid not null references rec.candidates (id),
  cv_file_id uuid not null references rec.cv_files (id),
  cover_note text not null default '' check (char_length(cover_note) <= 3000),
  stage rec.application_stage not null default 'submitted',
  rejection_reason text check (rejection_reason in ('experience', 'skills', 'qualifications', 'location', 'salary', 'role_filled', 'no_response', 'other')),
  rejection_note text check (char_length(rejection_note) <= 1000),
  consent_version text not null check (char_length(consent_version) between 1 and 40),
  idempotency_key uuid unique,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((stage = 'rejected') = (rejection_reason is not null))
);
create unique index applications_one_active_uq on rec.applications (vacancy_id, candidate_id) where stage not in ('rejected', 'withdrawn');
create index applications_vacancy_idx on rec.applications (vacancy_id, stage);
create trigger applications_updated before update on rec.applications for each row execute function core.tg_set_updated_at();

create table rec.application_transitions (from_stage rec.application_stage, to_stage rec.application_stage, primary key (from_stage, to_stage));
insert into rec.application_transitions
select f, t from unnest(array['submitted', 'screening', 'shortlisted', 'interview', 'offer']::rec.application_stage[]) f
cross join unnest(array['submitted', 'screening', 'shortlisted', 'interview', 'offer', 'rejected', 'withdrawn']::rec.application_stage[]) t
where f <> t;
insert into rec.application_transitions values ('offer', 'placed');

create table rec.application_stage_history (
  id uuid primary key default core.uuid_v7(),
  application_id uuid not null references rec.applications (id),
  from_status rec.application_stage, to_status rec.application_stage not null, reason text, actor_id uuid,
  created_at timestamptz not null default now()
);
create trigger application_stage_audit after insert on rec.application_stage_history
  for each row execute function audit.tg_status_history('job_application', 'job_application', 'application_id', 'rec.applications');

-- The one place an application moves. Staff need pipeline.write; every rejection has a human actor and a reason (REC-209).
create or replace function rec.fn_application_transition(p_id uuid, p_to rec.application_stage, p_reason text default null, p_note text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare
  a rec.applications;
begin
  select * into a from rec.applications where id = p_id for update;
  if not found then perform core.raise_error('NOT_FOUND', 'Application not found.'); end if;
  if p_to = 'withdrawn' and current_setting('rec.by_candidate', true) = '1' then
    null; -- the candidate's own withdrawal, checked by fn_withdraw_my_application
  else
    perform rec.require('recruitment.pipeline.write');
  end if;
  if not exists (select 1 from rec.application_transitions where from_stage = a.stage and to_stage = p_to) then
    perform core.raise_error('INVALID_TRANSITION', format('An application cannot go from %s to %s.', a.stage, p_to));
  end if;
  if p_to = 'rejected' and (p_reason is null or auth.uid() is null) then
    perform core.raise_error('VALIDATION_FAILED', 'Choose a reason. Every rejection is made by a person.');
  end if;
  if p_to = 'placed' and not exists (select 1 from rec.placements where application_id = a.id) then
    perform core.raise_error('VALIDATION_FAILED', 'Record the placement details first.');
  end if;
  update rec.applications set stage = p_to,
    rejection_reason = case when p_to = 'rejected' then p_reason end,
    rejection_note = case when p_to = 'rejected' then nullif(btrim(p_note), '') end
  where id = a.id;
  insert into rec.application_stage_history (application_id, from_status, to_status, reason, actor_id) values (a.id, a.stage, p_to, p_reason, auth.uid());
  update rec.candidates set last_activity_at = now() where id = a.candidate_id;
  perform core.fn_emit_event('recruitment.application.' || p_to::text, 'job_application', a.id, a.business_unit_id,
    jsonb_build_object('reference', a.reference, 'vacancy_id', a.vacancy_id));
end $$;

create or replace function rec.fn_bulk_move(p_ids uuid[], p_to rec.application_stage, p_reason text default null) returns int
language plpgsql security definer set search_path = '' as $$
declare
  v uuid;
  n int := 0;
begin
  if p_to in ('placed', 'withdrawn') then perform core.raise_error('VALIDATION_FAILED', 'Move these one at a time.'); end if;
  foreach v in array p_ids loop
    perform rec.fn_application_transition(v, p_to, p_reason);
    n := n + 1;
  end loop;
  return n;
end $$;

-- Public application (service role). The CV file is already stored privately; this records it as a new version and snapshots it.
create or replace function rec.fn_apply(p_vacancy uuid, p_full_name text, p_email text, p_phone text, p_location text, p_cover_note text,
  p_cv_path text, p_cv_sha bytea, p_cv_type text, p_cv_size int, p_consent_version text, p_idempotency_key uuid)
returns table (application_id uuid, reference text, created boolean)
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare
  v rec.vacancies;
  v_email text := lower(btrim(coalesce(p_email, '')));
  c rec.candidates;
  v_cv uuid;
  v_ref text;
  v_id uuid;
begin
  perform pg_advisory_xact_lock(hashtextextended('job-apply:' || v_email, 0));
  if exists (select 1 from rec.applications x where x.idempotency_key = p_idempotency_key) then
    return query select x.id, x.reference, false from rec.applications x where x.idempotency_key = p_idempotency_key; return;
  end if;
  select * into v from rec.vacancies where id = p_vacancy;
  if not found or v.status <> 'published' or (v.closes_at is not null and v.closes_at <= now()) then
    perform core.raise_error('VALIDATION_FAILED', 'This vacancy is no longer taking applications.');
  end if;
  select * into c from rec.candidates where email = v_email for update;
  if found then
    if exists (select 1 from rec.applications x where x.vacancy_id = v.id and x.candidate_id = c.id and x.stage not in ('rejected', 'withdrawn')) then
      perform core.raise_error('DUPLICATE_APPLICATION', 'You have already applied for this role. Follow it from your account.');
    end if;
    if not v.allow_reapply and exists (select 1 from rec.applications x where x.vacancy_id = v.id and x.candidate_id = c.id) then
      perform core.raise_error('DUPLICATE_APPLICATION', 'You applied for this role before, and it does not take a second application.');
    end if;
    update rec.candidates set full_name = btrim(p_full_name), phone_e164 = coalesce(nullif(p_phone, ''), phone_e164),
      location = coalesce(nullif(btrim(p_location), ''), location), last_activity_at = now() where id = c.id;
  else
    insert into rec.candidates (business_unit_id, customer_id, email, full_name, phone_e164, location)
    values (rec.unit(), crm.fn_customer_for_intake(p_full_name, v_email, nullif(p_phone, '')), v_email, btrim(p_full_name), nullif(p_phone, ''), btrim(coalesce(p_location, '')))
    returning * into c;
  end if;
  insert into rec.cv_files (candidate_id, version, path, sha256, content_type, size_bytes)
  values (c.id, coalesce((select max(version) from rec.cv_files where candidate_id = c.id), 0) + 1, p_cv_path, p_cv_sha, p_cv_type, p_cv_size)
  returning id into v_cv;
  loop
    v_ref := 'JA-' || core.random_code(5);
    exit when not exists (select 1 from rec.applications x where x.reference = v_ref);
  end loop;
  insert into rec.applications (reference, business_unit_id, vacancy_id, candidate_id, cv_file_id, cover_note, consent_version, idempotency_key)
  values (v_ref, v.business_unit_id, v.id, c.id, v_cv, btrim(coalesce(p_cover_note, '')), p_consent_version, p_idempotency_key)
  returning id into v_id;
  insert into rec.application_stage_history (application_id, from_status, to_status) values (v_id, null, 'submitted');
  perform core.fn_emit_event('recruitment.application.submitted', 'job_application', v_id, v.business_unit_id,
    jsonb_build_object('reference', v_ref, 'vacancy_id', v.id));
  return query select v_id, v_ref, true;
end $$;

-- Staff open a CV through a short link; each view is audited.
create or replace function rec.fn_cv_path(p_application uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_path text;
begin
  perform rec.require('recruitment.candidate.read');
  select f.path into v_path from rec.applications a join rec.cv_files f on f.id = a.cv_file_id where a.id = p_application;
  if v_path is null then perform core.raise_error('NOT_FOUND', 'CV not found.'); end if;
  perform audit.fn_log('cv.viewed', 'job_application', p_application, rec.unit(), '{}');
  return v_path;
end $$;

-- ---------------------------------------------------------------- interviews and placements (REC-207, REC-208)
create table rec.interviews (
  id uuid primary key default core.uuid_v7(),
  application_id uuid not null references rec.applications (id),
  starts_at timestamptz not null,
  mode text not null check (mode in ('in_person', 'phone', 'video')),
  location text not null default '' check (char_length(location) <= 300),
  panel text not null default '' check (char_length(panel) <= 300),
  outcome text not null default 'scheduled' check (outcome in ('scheduled', 'passed', 'not_passed', 'no_show', 'cancelled')),
  created_by uuid references auth.users (id),
  created_at timestamptz not null default now()
);

create or replace function rec.fn_schedule_interview(p_application uuid, p_starts_at timestamptz, p_mode text, p_location text, p_panel text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  a rec.applications;
  v_id uuid;
begin
  perform rec.require('recruitment.pipeline.write');
  select * into a from rec.applications where id = p_application for update;
  if not found then perform core.raise_error('NOT_FOUND', 'Application not found.'); end if;
  if a.stage in ('placed', 'rejected', 'withdrawn') then perform core.raise_error('VALIDATION_FAILED', 'This application is closed.'); end if;
  if p_starts_at <= now() then perform core.raise_error('VALIDATION_FAILED', 'Choose a time in the future.'); end if;
  insert into rec.interviews (application_id, starts_at, mode, location, panel, created_by)
  values (a.id, p_starts_at, p_mode, btrim(coalesce(p_location, '')), btrim(coalesce(p_panel, '')), auth.uid()) returning id into v_id;
  if a.stage <> 'interview' then perform rec.fn_application_transition(a.id, 'interview'); end if;
  perform core.fn_emit_event('recruitment.interview.scheduled', 'job_application', a.id, a.business_unit_id, jsonb_build_object('interview_id', v_id));
  return v_id;
end $$;

create or replace function rec.fn_interview_outcome(p_interview uuid, p_outcome text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform rec.require('recruitment.pipeline.write');
  update rec.interviews set outcome = p_outcome where id = p_interview;
  if not found then perform core.raise_error('NOT_FOUND', 'Interview not found.'); end if;
  perform audit.fn_log('interview.outcome', 'interview', p_interview, rec.unit(), jsonb_build_object('outcome', p_outcome));
end $$;

create table rec.placements (
  application_id uuid primary key references rec.applications (id),
  employer_id uuid references rec.employers (id),
  start_date date not null,
  fee_basis text not null check (char_length(btrim(fee_basis)) between 2 and 300),
  created_by uuid references auth.users (id),
  created_at timestamptz not null default now()
);

create or replace function rec.fn_record_placement(p_application uuid, p_start date, p_fee_basis text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  a rec.applications;
begin
  perform rec.require('recruitment.pipeline.write');
  select * into a from rec.applications where id = p_application for update;
  if not found then perform core.raise_error('NOT_FOUND', 'Application not found.'); end if;
  if a.stage <> 'offer' then perform core.raise_error('VALIDATION_FAILED', 'Move the application to Offer first.'); end if;
  insert into rec.placements (application_id, employer_id, start_date, fee_basis, created_by)
  values (a.id, (select employer_id from rec.vacancies where id = a.vacancy_id), p_start, btrim(p_fee_basis), auth.uid());
  perform rec.fn_application_transition(a.id, 'placed');
end $$;

-- ---------------------------------------------------------------- shares (REC-206) and the employer view
create table rec.candidate_shares (
  id uuid primary key default core.uuid_v7(),
  application_id uuid not null references rec.applications (id),
  employer_id uuid not null references rec.employers (id),
  scope text not null check (scope in ('profile', 'cv', 'both')),
  approved_by uuid not null references auth.users (id),
  expires_at timestamptz not null,
  revoked_at timestamptz,
  created_at timestamptz not null default now(),
  check (expires_at > created_at)
);
create unique index candidate_shares_live_uq on rec.candidate_shares (application_id, employer_id) where revoked_at is null;

create or replace function rec.fn_share_candidate(p_application uuid, p_scope text, p_days int default 30) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  a rec.applications;
  v_employer uuid;
  v_id uuid;
begin
  perform rec.require('recruitment.candidate.share');
  select * into a from rec.applications where id = p_application;
  if not found then perform core.raise_error('NOT_FOUND', 'Application not found.'); end if;
  if a.stage in ('rejected', 'withdrawn') then perform core.raise_error('VALIDATION_FAILED', 'This application is closed.'); end if;
  select v.employer_id into v_employer from rec.vacancies v join rec.employers e on e.id = v.employer_id and e.status = 'verified' where v.id = a.vacancy_id;
  if v_employer is null then perform core.raise_error('VALIDATION_FAILED', 'This vacancy has no verified employer to share with.'); end if;
  if p_days not between 1 and 90 then perform core.raise_error('VALIDATION_FAILED', 'Share for 1 to 90 days.'); end if;
  update rec.candidate_shares set revoked_at = now() where application_id = a.id and employer_id = v_employer and revoked_at is null;
  insert into rec.candidate_shares (application_id, employer_id, scope, approved_by, expires_at)
  values (a.id, v_employer, p_scope, auth.uid(), now() + make_interval(days => p_days)) returning id into v_id;
  perform audit.fn_log('candidate.shared', 'job_application', a.id, a.business_unit_id, jsonb_build_object('employer_id', v_employer, 'scope', p_scope, 'days', p_days));
  perform core.fn_emit_event('recruitment.candidate.shared', 'job_application', a.id, a.business_unit_id, jsonb_build_object('share_id', v_id));
  return v_id;
end $$;

create or replace function rec.fn_revoke_share(p_share uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform rec.require('recruitment.candidate.share');
  update rec.candidate_shares set revoked_at = now() where id = p_share and revoked_at is null;
  if not found then perform core.raise_error('NOT_FOUND', 'Share not found or already ended.'); end if;
  perform audit.fn_log('candidate.share_revoked', 'candidate_share', p_share, rec.unit(), '{}');
end $$;

-- The signed-in employer: linked by account, or claimed once by their confirmed email.
create or replace function rec.my_employer_id() returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v uuid;
begin
  if auth.uid() is null then return null; end if;
  select id into v from rec.employers where user_id = auth.uid();
  if v is not null then return v; end if;
  update rec.employers set user_id = auth.uid() where user_id is null and email = crm.my_verified_email() returning id into v;
  if v is not null then perform audit.fn_log('employer.account_linked', 'employer', v, rec.unit(), '{}'); end if;
  return v;
end $$;

create or replace function rec.fn_my_employer() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v uuid := rec.my_employer_id();
begin
  if v is null then return null; end if;
  return (select jsonb_build_object(
    'reference', e.reference, 'organisation', e.organisation, 'status', e.status,
    'vacancies', coalesce((select jsonb_agg(jsonb_build_object('title', x.title, 'slug', x.slug, 'status', x.status,
        'applications', (select count(*) from rec.applications a where a.vacancy_id = x.id)) order by x.created_at desc)
      from rec.vacancies x where x.employer_id = e.id), '[]'),
    'shared', coalesce((select jsonb_agg(jsonb_build_object('share_id', s.id, 'name', c.full_name, 'location', c.location, 'vacancy', x.title,
        'scope', s.scope, 'expires_at', s.expires_at, 'stage', a.stage) order by s.created_at desc)
      from rec.candidate_shares s join rec.applications a on a.id = s.application_id join rec.candidates c on c.id = a.candidate_id
      join rec.vacancies x on x.id = a.vacancy_id
      where s.employer_id = e.id and s.revoked_at is null and s.expires_at > now()), '[]'))
    from rec.employers e where e.id = v);
end $$;

-- An employer opens a shared CV: only within a live share whose scope includes the CV. Audited.
create or replace function rec.fn_shared_cv_path(p_share uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_path text;
  v_app uuid;
begin
  select f.path, a.id into v_path, v_app from rec.candidate_shares s join rec.applications a on a.id = s.application_id join rec.cv_files f on f.id = a.cv_file_id
  where s.id = p_share and s.employer_id = rec.my_employer_id() and s.revoked_at is null and s.expires_at > now() and s.scope in ('cv', 'both');
  if v_path is null then perform core.raise_error('NOT_FOUND', 'This CV is not shared with you, or the share has ended.'); end if;
  perform audit.fn_log('cv.viewed_by_employer', 'job_application', v_app, rec.unit(), jsonb_build_object('share_id', p_share));
  return v_path;
end $$;

-- ---------------------------------------------------------------- candidate view (REC-106)
create or replace function rec.candidate_label(s rec.application_stage) returns text language sql immutable as $$
  select case s when 'submitted' then 'Received' when 'screening' then 'Under review' when 'shortlisted' then 'Under review'
    when 'interview' then 'Interview' when 'offer' then 'Offer' when 'placed' then 'Hired' when 'rejected' then 'Not taken forward'
    when 'withdrawn' then 'Withdrawn' end
$$;

create or replace function rec.fn_my_applications() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null or crm.my_verified_email() is null then perform core.raise_error('FORBIDDEN', 'Confirm your email first.'); end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object('id', a.id, 'reference', a.reference, 'vacancy', v.title, 'slug', v.slug, 'label', rec.candidate_label(a.stage),
      'open', a.stage not in ('placed', 'rejected', 'withdrawn'), 'created_at', a.created_at,
      'interview', (select jsonb_build_object('starts_at', i.starts_at, 'mode', i.mode, 'location', i.location) from rec.interviews i
        where i.application_id = a.id and i.outcome = 'scheduled' and i.starts_at > now() order by i.starts_at limit 1)) order by a.created_at desc)
    from rec.applications a join rec.candidates c on c.id = a.candidate_id join rec.vacancies v on v.id = a.vacancy_id
    where c.email = crm.my_verified_email()), '[]');
end $$;

create or replace function rec.fn_withdraw_my_application(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from rec.applications a join rec.candidates c on c.id = a.candidate_id where a.id = p_id and c.email = crm.my_verified_email()) then
    perform core.raise_error('NOT_FOUND', 'Application not found.');
  end if;
  perform set_config('rec.by_candidate', '1', true);
  perform rec.fn_application_transition(p_id, 'withdrawn');
  perform set_config('rec.by_candidate', '', true);
end $$;

-- ---------------------------------------------------------------- access
alter table rec.employers enable row level security;
alter table rec.employer_transitions enable row level security;
alter table rec.employer_status_history enable row level security;
alter table rec.vacancies enable row level security;
alter table rec.vacancy_transitions enable row level security;
alter table rec.vacancy_status_history enable row level security;
alter table rec.candidates enable row level security;
alter table rec.cv_files enable row level security;
alter table rec.applications enable row level security;
alter table rec.application_transitions enable row level security;
alter table rec.application_stage_history enable row level security;
alter table rec.interviews enable row level security;
alter table rec.placements enable row level security;
alter table rec.candidate_shares enable row level security;

revoke all on all tables in schema rec from public, anon, authenticated;
grant select on all tables in schema rec to authenticated;
grant all on all tables in schema rec to service_role;

create policy employers_staff on rec.employers for select to authenticated using (rec.can('recruitment.pipeline.write'));
create policy employer_history_staff on rec.employer_status_history for select to authenticated using (rec.can('recruitment.pipeline.write'));
create policy vacancies_staff on rec.vacancies for select to authenticated using (rec.can('recruitment.pipeline.write'));
create policy vacancy_history_staff on rec.vacancy_status_history for select to authenticated using (rec.can('recruitment.pipeline.write'));
-- Candidate data is sensitive: only with recruitment.candidate.read, which needs two-step sign-in (FND-AUTH-04).
create policy candidates_staff on rec.candidates for select to authenticated using (rec.can('recruitment.candidate.read'));
create policy cv_files_staff on rec.cv_files for select to authenticated using (rec.can('recruitment.candidate.read'));
create policy applications_staff on rec.applications for select to authenticated using (rec.can('recruitment.candidate.read'));
create policy application_history_staff on rec.application_stage_history for select to authenticated using (rec.can('recruitment.candidate.read'));
create policy interviews_staff on rec.interviews for select to authenticated using (rec.can('recruitment.candidate.read'));
create policy placements_staff on rec.placements for select to authenticated using (rec.can('recruitment.candidate.read'));
create policy shares_staff on rec.candidate_shares for select to authenticated using (rec.can('recruitment.candidate.read'));
create policy transitions_read_e on rec.employer_transitions for select to authenticated using (true);
create policy transitions_read_v on rec.vacancy_transitions for select to authenticated using (true);
create policy transitions_read_a on rec.application_transitions for select to authenticated using (true);

revoke execute on all functions in schema rec from public;
grant execute on function rec.unit(), rec.can(text), rec.candidate_label(rec.application_stage) to authenticated, service_role;
grant execute on function rec.fn_employer_transition(uuid, rec.employer_status, text),
  rec.fn_save_vacancy(uuid, uuid, text, text, text, rec.work_mode, text, bigint, bigint, text, text, text, timestamptz, boolean, boolean),
  rec.fn_vacancy_transition(uuid, rec.vacancy_status), rec.fn_application_transition(uuid, rec.application_stage, text, text),
  rec.fn_bulk_move(uuid[], rec.application_stage, text), rec.fn_cv_path(uuid), rec.fn_schedule_interview(uuid, timestamptz, text, text, text),
  rec.fn_interview_outcome(uuid, text), rec.fn_record_placement(uuid, date, text), rec.fn_share_candidate(uuid, text, int), rec.fn_revoke_share(uuid),
  rec.fn_my_employer(), rec.fn_shared_cv_path(uuid), rec.fn_my_applications(), rec.fn_withdraw_my_application(uuid) to authenticated;
grant execute on function rec.fn_register_employer(text, text, text, text, text, text, text, uuid),
  rec.fn_apply(uuid, text, text, text, text, text, text, bytea, text, int, text, uuid) to service_role;
grant execute on function rec.fn_public_vacancies(), rec.fn_public_vacancy(text) to anon, authenticated, service_role;

insert into ntf.rules (event_type, category, priority, audience, permission_key, title, body, deep_link) values
  ('recruitment.application.submitted', 'recruitment', 'normal', 'permission', 'recruitment.pipeline.write', 'New job application. {unit}.', 'Reference {reference}.', '/admin/recruitment'),
  ('recruitment.employer.submitted', 'recruitment', 'normal', 'permission', 'recruitment.vacancy.publish', 'New employer to verify. {unit}.', 'Reference {reference}.', '/admin/recruitment/employers');
