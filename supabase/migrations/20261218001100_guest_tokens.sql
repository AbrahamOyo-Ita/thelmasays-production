-- FND-ID-02 / SEC-06: guest status links. A reference alone never opens a record.
-- The link carries a random 256-bit token; only its SHA-256 hash is stored (D-031).

create table core.guest_tokens (
  id uuid primary key default gen_random_uuid(),
  record_type text not null check (record_type in ('enquiry')),
  record_id uuid not null,
  token_hash bytea not null unique check (octet_length(token_hash) = 32),
  expires_at timestamptz not null default now() + interval '90 days',
  revoked_at timestamptz,
  last_used_at timestamptz,
  created_at timestamptz not null default now()
);
create index guest_tokens_record_idx on core.guest_tokens (record_type, record_id);

alter table core.guest_tokens enable row level security;
revoke all on core.guest_tokens from public, anon, authenticated;
grant select on core.guest_tokens to authenticated;
grant all on core.guest_tokens to service_role;

-- Staff who can read the enquiry can see that links exist (never the token: only a hash is stored).
create policy guest_tokens_staff_read on core.guest_tokens for select to authenticated using (
  record_type = 'enquiry' and exists (
    select 1 from crm.enquiries e where e.id = record_id and core.auth_has_permission('crm.enquiry.read', e.business_unit_id)));

-- Issued by the server in the same transaction as the record (service role only).
create or replace function core.fn_issue_guest_token(p_record_type text, p_record_id uuid, p_token_hash bytea) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
begin
  if p_record_type = 'enquiry' and not exists (select 1 from crm.enquiries where id = p_record_id) then
    perform core.raise_error('NOT_FOUND', 'Record not found.');
  end if;
  insert into core.guest_tokens (record_type, record_id, token_hash) values (p_record_type, p_record_id, p_token_hash)
  returning id into v_id;
  return v_id;
end $$;

-- What a guest may see: no name, phone, email or address, so a forwarded link leaks little.
create or replace function core.fn_guest_enquiry_status(p_reference text, p_token_hash bytea)
returns table (reference text, unit_name text, service_key text, status crm.enquiry_status, created_at timestamptz,
               preferred_date text, time_window text, area text, expires_at timestamptz)
language plpgsql security definer set search_path = '' as $$
declare
  v_token core.guest_tokens;
begin
  select t.* into v_token from core.guest_tokens t
  join crm.enquiries e on e.id = t.record_id and t.record_type = 'enquiry'
  where t.token_hash = p_token_hash and e.reference = upper(p_reference)
    and t.revoked_at is null and t.expires_at > now() and e.status <> 'spam';
  if v_token.id is null then return; end if;
  update core.guest_tokens set last_used_at = now() where id = v_token.id;
  return query
    select e.reference, u.name, e.service_key, e.status, e.created_at,
           e.details->>'preferredDate', e.details->>'timeWindow', e.details->>'area', v_token.expires_at
    from crm.enquiries e join core.business_units u on u.id = e.business_unit_id
    where e.id = v_token.record_id;
end $$;

create or replace function core.fn_revoke_guest_tokens(p_record_type text, p_record_id uuid) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  v_unit uuid;
  v_count integer;
begin
  if p_record_type <> 'enquiry' then perform core.raise_error('VALIDATION_FAILED', 'Unknown record type.'); end if;
  select business_unit_id into v_unit from crm.enquiries where id = p_record_id;
  if v_unit is null then perform core.raise_error('NOT_FOUND', 'Record not found.'); end if;
  perform core.require_permission('crm.enquiry.write', v_unit);
  update core.guest_tokens set revoked_at = now()
  where record_type = p_record_type and record_id = p_record_id and revoked_at is null;
  get diagnostics v_count = row_count;
  perform audit.fn_log('guest_link.revoked', 'enquiry', p_record_id, v_unit, jsonb_build_object('count', v_count));
  return v_count;
end $$;

revoke execute on function core.fn_issue_guest_token(text, uuid, bytea), core.fn_guest_enquiry_status(text, bytea),
  core.fn_revoke_guest_tokens(text, uuid) from public;
grant execute on function core.fn_issue_guest_token(text, uuid, bytea) to service_role;
grant execute on function core.fn_guest_enquiry_status(text, bytea) to anon, authenticated, service_role;
grant execute on function core.fn_revoke_guest_tokens(text, uuid) to authenticated, service_role;
