-- Foundation: schemas, id generation and shared helpers. PRD section 17.
-- Never edit this file once applied. New change, new migration.

create schema if not exists extensions;
create extension if not exists btree_gist with schema extensions;

create schema if not exists core;
create schema if not exists crm;
create schema if not exists ops;
create schema if not exists fin;
create schema if not exists ntf;
create schema if not exists cms;
create schema if not exists audit;
create schema if not exists rpt;

revoke all on schema core, crm, ops, fin, ntf, cms, audit, rpt from public;
grant usage on schema core, crm, ops, fin, ntf, cms, audit, rpt to authenticated, service_role;
grant usage on schema core, cms to anon;

-- Functions are not executable by PUBLIC unless granted explicitly.
alter default privileges in schema core, crm, ops, fin, ntf, cms, audit, rpt revoke execute on functions from public;

-- UUID v7 (time ordered). Postgres 17 has no built-in; Postgres 18's uuidv7() can replace this later.
create or replace function core.uuid_v7() returns uuid
language plpgsql volatile set search_path = '' as $$
declare
  ms bigint := floor(extract(epoch from clock_timestamp()) * 1000);
  b bytea := uuid_send(gen_random_uuid());
begin
  b := set_byte(b, 0, ((ms >> 40) & 255)::int);
  b := set_byte(b, 1, ((ms >> 32) & 255)::int);
  b := set_byte(b, 2, ((ms >> 24) & 255)::int);
  b := set_byte(b, 3, ((ms >> 16) & 255)::int);
  b := set_byte(b, 4, ((ms >> 8) & 255)::int);
  b := set_byte(b, 5, (ms & 255)::int);
  b := set_byte(b, 6, (get_byte(b, 6) & 15) | 112);  -- version 7
  b := set_byte(b, 8, (get_byte(b, 8) & 63) | 128);  -- RFC 4122 variant
  return encode(b, 'hex')::uuid;
end $$;
grant execute on function core.uuid_v7() to anon, authenticated, service_role;

create or replace function core.tg_set_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;

-- Request correlation (NFR-OBS-01). Servers set app.request_id per transaction.
create or replace function core.request_id() returns text
language sql stable set search_path = '' as $$ select nullif(current_setting('app.request_id', true), '') $$;
grant execute on function core.request_id() to authenticated, service_role;

-- Uniform domain errors: message is the PRD error code, detail is human text.
create or replace function core.raise_error(p_code text, p_detail text default null) returns void
language plpgsql set search_path = '' as $$
begin
  raise exception using message = p_code, detail = coalesce(p_detail, p_code),
    errcode = case p_code when 'FORBIDDEN' then '42501' when 'NOT_FOUND' then 'P0002' else 'P0001' end;
end $$;
grant execute on function core.raise_error(text, text) to authenticated, service_role;
