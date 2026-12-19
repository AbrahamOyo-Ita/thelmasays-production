-- COA-006/007: configurable session types. No fee or copy is seeded on Thelma's behalf.
create type ops.coaching_delivery_mode as enum ('virtual', 'in_person');
create table ops.coaching_session_types (
  id uuid primary key default core.uuid_v7(),
  key text not null unique check (key ~ '^[a-z0-9_-]+$'),
  name text not null check (char_length(name) between 2 and 120),
  description text not null default '' check (char_length(description) <= 2000),
  duration_minutes integer not null check (duration_minutes between 15 and 480 and duration_minutes % 15 = 0),
  mode ops.coaching_delivery_mode not null,
  fee_kobo bigint check (fee_kobo is null or fee_kobo between 0 and 100000000000),
  fee_approved boolean not null default false,
  minimum_notice_minutes integer not null default 1440 check (minimum_notice_minutes between 0 and 43200),
  buffer_before_minutes integer not null default 0 check (buffer_before_minutes between 0 and 1440),
  buffer_after_minutes integer not null default 0 check (buffer_after_minutes between 0 and 1440),
  hold_minutes integer not null default 15 check (hold_minutes between 1 and 60),
  prep_notes text not null default '' check (char_length(prep_notes) <= 3000),
  cancellation_policy text not null default '' check (char_length(cancellation_policy) <= 3000),
  reschedule_cutoff_hours integer not null default 24 check (reschedule_cutoff_hours between 0 and 720),
  enquiry_only boolean not null default false,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references auth.users(id),
  check (fee_approved = false or fee_kobo is not null)
);
create trigger coaching_session_types_updated before update on ops.coaching_session_types
  for each row execute function core.tg_set_updated_at();
alter table ops.coaching_session_types enable row level security;
revoke all on ops.coaching_session_types from public, anon, authenticated;
grant select on ops.coaching_session_types to authenticated;
grant all on ops.coaching_session_types to service_role;
create policy coaching_session_types_staff_read on ops.coaching_session_types for select to authenticated using (
  core.auth_has_permission('calendar.manage', (select id from core.business_units where slug = 'coaching')));

create or replace function core.fn_public_coaching_session_types()
returns table (id uuid, key text, name text, description text, duration_minutes integer,
  mode ops.coaching_delivery_mode, fee_kobo bigint, minimum_notice_minutes integer,
  buffer_before_minutes integer, buffer_after_minutes integer, hold_minutes integer,
  prep_notes text, cancellation_policy text, reschedule_cutoff_hours integer, enquiry_only boolean)
language sql stable security definer set search_path = '' as $$
  select t.id, t.key, t.name, t.description, t.duration_minutes, t.mode,
    case when t.fee_approved and not t.enquiry_only then t.fee_kobo else null end,
    t.minimum_notice_minutes, t.buffer_before_minutes, t.buffer_after_minutes, t.hold_minutes,
    t.prep_notes, t.cancellation_policy, t.reschedule_cutoff_hours, t.enquiry_only
  from ops.coaching_session_types t where t.active order by t.name
$$;
revoke execute on function core.fn_public_coaching_session_types() from public;
grant execute on function core.fn_public_coaching_session_types() to anon, authenticated, service_role;
