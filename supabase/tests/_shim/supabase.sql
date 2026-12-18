-- TEST ONLY. Recreates the small part of the Supabase platform our migrations rely on, so they run on
-- plain Postgres (D-019). Never applied to a real Supabase project (it already provides all of this).
do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon nologin noinherit; end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated nologin noinherit; end if;
  if not exists (select 1 from pg_roles where rolname = 'service_role') then create role service_role nologin noinherit bypassrls; end if;
end $$;
grant anon, authenticated, service_role to current_user;

create schema if not exists auth;
create schema if not exists extensions;
grant usage on schema auth, extensions to anon, authenticated, service_role;

create table if not exists auth.users (
  id uuid primary key default gen_random_uuid(),
  email text,
  email_confirmed_at timestamptz,
  phone text,
  raw_user_meta_data jsonb not null default '{}',
  created_at timestamptz not null default now()
);
grant select on auth.users to service_role;

create or replace function auth.uid() returns uuid language sql stable as $$
  select coalesce(nullif(current_setting('request.jwt.claim.sub', true), ''),
                  (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub'))::uuid
$$;
create or replace function auth.jwt() returns jsonb language sql stable as $$
  select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb
$$;
create or replace function auth.role() returns text language sql stable as $$
  select coalesce(nullif(current_setting('request.jwt.claim.role', true), ''), auth.jwt() ->> 'role')
$$;
grant execute on function auth.uid(), auth.jwt(), auth.role() to anon, authenticated, service_role;

-- Test helpers (similar to basejump supabase_test_helpers). Bodies refer to tables created later by migrations.
set check_function_bodies = off;
create schema if not exists tests;
grant usage on schema tests to anon, authenticated, service_role;

create or replace function tests.create_user(p_email text, p_name text default 'Test User') returns uuid
language sql security definer as $$
  insert into auth.users (email, email_confirmed_at, raw_user_meta_data)
  values (lower(p_email), now(), jsonb_build_object('full_name', p_name)) returning id
$$;

-- Act as a signed-in user for the rest of the transaction. Pass aal2 for MFA-verified sessions.
create or replace function tests.act_as(p_user uuid, p_aal text default 'aal1') returns void
language plpgsql as $$
begin
  perform set_config('request.jwt.claims', jsonb_build_object('sub', p_user, 'role', 'authenticated', 'aal', p_aal,
    'email', (select email from auth.users where id = p_user))::text, true);
  execute 'set local role authenticated';
end $$;

create or replace function tests.act_as_anon() returns void
language plpgsql as $$
begin
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  execute 'set local role anon';
end $$;

create or replace function tests.act_as_service() returns void
language plpgsql as $$
begin
  perform set_config('request.jwt.claims', '{"role":"service_role"}', true);
  execute 'set local role service_role';
end $$;

-- Back to the superuser (role reset keeps the transaction).
create or replace function tests.reset_role() returns void
language plpgsql as $$
begin
  perform set_config('request.jwt.claims', '', true);
  execute 'reset role';
end $$;

-- Grant a role in one unit (slug) or globally (null).
create or replace function tests.grant_role(p_user uuid, p_role text, p_unit_slug text default null) returns void
language sql security definer as $$
  insert into core.staff_memberships (user_id, role_id, business_unit_id)
  select p_user, r.id, (select id from core.business_units where slug = p_unit_slug)
  from core.roles r where r.key = p_role
$$;

grant execute on all functions in schema tests to anon, authenticated, service_role;

-- Remember ids across role switches within one transaction (no psql \gset in our runner).
create or replace function tests.remember(p_name text, p_id uuid) returns uuid
language sql as $$ select set_config('tests.' || p_name, p_id::text, true)::uuid $$;
create or replace function tests.id(p_name text) returns uuid
language sql stable as $$ select current_setting('tests.' || p_name)::uuid $$;
create or replace function tests.unit(p_slug text) returns uuid
language sql stable security definer as $$ select id from core.business_units where slug = p_slug $$;
grant execute on all functions in schema tests to anon, authenticated, service_role;
