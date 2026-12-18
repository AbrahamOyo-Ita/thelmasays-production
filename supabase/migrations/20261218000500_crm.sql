-- CRM: customers, enquiries, unit-scoped notes, duplicate review and merge. FND-CRM-01..07.

create extension if not exists pgcrypto with schema extensions;

-- ---------------------------------------------------------------- references

-- Human reference body: 5 chars from an alphabet with no 0/O, 1/I/L or U.
create or replace function core.random_code(p_len int default 5) returns text
language plpgsql volatile set search_path = '' as $$
declare
  alphabet constant text := '23456789ABCDEFGHJKMNPQRSTVWXYZ';
  bytes bytea := extensions.gen_random_bytes(p_len);
  out text := '';
begin
  for i in 0 .. p_len - 1 loop
    out := out || substr(alphabet, (get_byte(bytes, i) % 30) + 1, 1);
  end loop;
  return out;
end $$;
grant execute on function core.random_code(int) to service_role;

-- ---------------------------------------------------------------- tables

create table crm.customers (
  id uuid primary key default core.uuid_v7(),
  user_id uuid unique references auth.users (id) on delete set null,
  full_name text not null check (char_length(full_name) between 1 and 120),
  email text check (email = lower(trim(email)) and email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  email_verified_at timestamptz,
  phone_e164 text check (phone_e164 ~ '^\+[1-9][0-9]{7,14}$'),
  phone_verified_at timestamptz,
  merged_into_id uuid references crm.customers (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references auth.users (id),
  check (email is not null or phone_e164 is not null),
  check (email_verified_at is null or email is not null),
  check (phone_verified_at is null or phone_e164 is not null),
  check (merged_into_id is distinct from id)
);
create trigger customers_updated before update on crm.customers for each row execute function core.tg_set_updated_at();
-- FND-CRM-02: a verified email or phone identifies one live customer.
create unique index customers_verified_email_uq on crm.customers (email) where email_verified_at is not null and merged_into_id is null;
create unique index customers_verified_phone_uq on crm.customers (phone_e164) where phone_verified_at is not null and merged_into_id is null;
create index customers_email_idx on crm.customers (email) where merged_into_id is null;
create index customers_phone_idx on crm.customers (phone_e164) where merged_into_id is null;

create type crm.enquiry_status as enum ('new', 'in_progress', 'quoted', 'won', 'lost', 'spam');
create type crm.enquiry_source as enum ('web_form', 'whatsapp', 'phone', 'email', 'referral', 'event', 'walk_in', 'other');

create table crm.enquiries (
  id uuid primary key default core.uuid_v7(),
  reference text not null unique check (reference ~ '^[A-Z]{2,3}-[2-9A-Z]{5}$'),
  business_unit_id uuid not null references core.business_units (id),
  customer_id uuid not null references crm.customers (id),
  service_key text not null check (service_key ~ '^[a-z0-9_-]+$'),
  source crm.enquiry_source not null,
  status crm.enquiry_status not null default 'new',
  owner_id uuid references auth.users (id),
  due_at timestamptz not null,
  first_response_at timestamptz,
  lost_reason text check (char_length(lost_reason) <= 500),
  details jsonb not null default '{}',
  -- FND-CRM-07: attribution
  utm_source text check (char_length(utm_source) <= 120),
  utm_medium text check (char_length(utm_medium) <= 120),
  utm_campaign text check (char_length(utm_campaign) <= 120),
  utm_term text check (char_length(utm_term) <= 120),
  utm_content text check (char_length(utm_content) <= 120),
  first_touch_channel text check (char_length(first_touch_channel) <= 60),
  landing_path text check (char_length(landing_path) <= 300),
  idempotency_key uuid unique,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references auth.users (id)
);
create trigger enquiries_updated before update on crm.enquiries for each row execute function core.tg_set_updated_at();
create index enquiries_unit_status_idx on crm.enquiries (business_unit_id, status, due_at);
create index enquiries_customer_idx on crm.enquiries (customer_id);
create index enquiries_owner_idx on crm.enquiries (owner_id) where status in ('new', 'in_progress', 'quoted');

create table crm.enquiry_status_history (
  id uuid primary key default core.uuid_v7(),
  enquiry_id uuid not null references crm.enquiries (id),
  from_status crm.enquiry_status,
  to_status crm.enquiry_status not null,
  reason text,
  actor_id uuid,
  created_at timestamptz not null default now()
);
create index enquiry_history_idx on crm.enquiry_status_history (enquiry_id, created_at);

-- FND-CRM-05: every note belongs to exactly one unit.
create table crm.notes (
  id uuid primary key default core.uuid_v7(),
  business_unit_id uuid not null references core.business_units (id),
  customer_id uuid not null references crm.customers (id),
  enquiry_id uuid references crm.enquiries (id),
  body text not null check (char_length(body) between 1 and 5000),
  author_id uuid not null references auth.users (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger notes_updated before update on crm.notes for each row execute function core.tg_set_updated_at();
create index notes_customer_unit_idx on crm.notes (customer_id, business_unit_id, created_at desc);
create index notes_enquiry_idx on crm.notes (enquiry_id, created_at desc);

create table crm.duplicate_candidates (
  id uuid primary key default core.uuid_v7(),
  customer_id uuid not null references crm.customers (id),
  possible_duplicate_id uuid not null references crm.customers (id),
  reason text not null check (reason in ('same_email', 'same_phone')),
  status text not null default 'open' check (status in ('open', 'merged', 'dismissed')),
  resolved_by uuid references auth.users (id),
  resolved_at timestamptz,
  created_at timestamptz not null default now(),
  check (customer_id <> possible_duplicate_id),
  unique (customer_id, possible_duplicate_id, reason)
);
create index duplicate_candidates_open_idx on crm.duplicate_candidates (created_at) where status = 'open';

-- ---------------------------------------------------------------- access helpers

create or replace function core.auth_is_owner_of_customer(p_customer uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from crm.customers c where c.id = p_customer and c.user_id = auth.uid() and auth.uid() is not null)
$$;
grant execute on function core.auth_is_owner_of_customer(uuid) to authenticated, service_role;

-- Staff can read a customer if they hold crm.customer.read globally, or in a unit where the customer has an enquiry.
create or replace function crm.auth_can_read_customer(p_customer uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select core.auth_has_permission('crm.customer.read')
    or exists (select 1 from crm.enquiries e
               where e.customer_id = p_customer and core.auth_has_permission('crm.customer.read', e.business_unit_id))
$$;
grant execute on function crm.auth_can_read_customer(uuid) to authenticated, service_role;

-- ---------------------------------------------------------------- RLS

alter table crm.customers enable row level security;
alter table crm.enquiries enable row level security;
alter table crm.enquiry_status_history enable row level security;
alter table crm.notes enable row level security;
alter table crm.duplicate_candidates enable row level security;

revoke all on crm.customers, crm.enquiries, crm.enquiry_status_history, crm.notes, crm.duplicate_candidates
  from public, anon, authenticated;
grant select on crm.customers, crm.enquiries, crm.enquiry_status_history, crm.notes, crm.duplicate_candidates to authenticated;
grant all on crm.customers, crm.enquiries, crm.enquiry_status_history, crm.notes, crm.duplicate_candidates to service_role;
-- Customers may correct their own name. Contact details change through verification flows only.
grant update (full_name) on crm.customers to authenticated;

create policy customers_read on crm.customers for select to authenticated
  using (user_id = auth.uid() or crm.auth_can_read_customer(id));
create policy customers_own_update on crm.customers for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy enquiries_read on crm.enquiries for select to authenticated
  using (core.auth_has_permission('crm.enquiry.read', business_unit_id) or core.auth_is_owner_of_customer(customer_id));

create policy enquiry_history_read on crm.enquiry_status_history for select to authenticated
  using (exists (select 1 from crm.enquiries e where e.id = enquiry_id
                 and core.auth_has_permission('crm.enquiry.read', e.business_unit_id)));

create policy notes_read on crm.notes for select to authenticated
  using (core.auth_has_permission('crm.note.read', business_unit_id));

create policy duplicates_read on crm.duplicate_candidates for select to authenticated
  using (core.auth_has_permission('crm.merge'));

-- ---------------------------------------------------------------- intake (FND-CRM-01, 02, 04, 07)

-- Called by the server for every inbound form, as service_role (public forms) or as the signed-in customer's
-- server session. Never trusts the form to identify an existing customer: an anonymous submission always
-- creates a new customer and flags possible duplicates for review.
create or replace function crm.fn_intake_enquiry(
  p_unit_slug text,
  p_service_key text,
  p_source crm.enquiry_source,
  p_full_name text,
  p_email text,
  p_phone_e164 text,
  p_details jsonb default '{}',
  p_attribution jsonb default '{}',
  p_idempotency_key uuid default null
) returns table (enquiry_id uuid, reference text, customer_id uuid, created boolean)
language plpgsql security definer set search_path = '' as $$
declare
  v_unit core.business_units;
  v_customer uuid;
  v_enquiry uuid;
  v_reference text;
  v_email text := nullif(lower(trim(p_email)), '');
  v_user uuid := auth.uid();
begin
  -- Same key from parallel requests: wait for the first to commit, then return its result.
  if p_idempotency_key is not null then
    perform pg_advisory_xact_lock(hashtextextended('idem:' || p_idempotency_key::text, 0));
  end if;
  if p_idempotency_key is not null then
    return query select e.id, e.reference, e.customer_id, false from crm.enquiries e where e.idempotency_key = p_idempotency_key;
    if found then return; end if;
  end if;

  select * into v_unit from core.business_units u where u.slug = p_unit_slug and u.status = 'active';
  if v_unit.id is null then perform core.raise_error('NOT_FOUND', 'That service is not taking requests.'); end if;
  if v_email is null and nullif(p_phone_e164, '') is null then
    perform core.raise_error('VALIDATION_FAILED', 'Add an email address or phone number.');
  end if;

  -- A signed-in customer is matched through their account; nobody else is matched automatically.
  if v_user is not null then
    select c.id into v_customer from crm.customers c where c.user_id = v_user and c.merged_into_id is null;
  end if;

  if v_customer is null then
    insert into crm.customers (user_id, full_name, email, phone_e164, created_by)
    values (v_user, trim(p_full_name), v_email, nullif(p_phone_e164, ''), v_user)
    returning id into v_customer;

    insert into crm.duplicate_candidates (customer_id, possible_duplicate_id, reason)
    select v_customer, c.id, case when c.email = v_email then 'same_email' else 'same_phone' end
    from crm.customers c
    where c.id <> v_customer and c.merged_into_id is null
      and (c.email = v_email or c.phone_e164 = nullif(p_phone_e164, ''))
    on conflict do nothing;
  end if;

  for attempt in 1 .. 8 loop
    v_reference := v_unit.reference_prefix || '-' || core.random_code(5);
    begin
      insert into crm.enquiries (reference, business_unit_id, customer_id, service_key, source, due_at, details,
        utm_source, utm_medium, utm_campaign, utm_term, utm_content, first_touch_channel, landing_path,
        idempotency_key, created_by)
      values (v_reference, v_unit.id, v_customer, p_service_key, p_source, now() + make_interval(mins => v_unit.sla_minutes),
        coalesce(p_details, '{}'),
        left(p_attribution ->> 'utm_source', 120), left(p_attribution ->> 'utm_medium', 120),
        left(p_attribution ->> 'utm_campaign', 120), left(p_attribution ->> 'utm_term', 120),
        left(p_attribution ->> 'utm_content', 120), left(p_attribution ->> 'first_touch_channel', 60),
        left(p_attribution ->> 'landing_path', 300), p_idempotency_key, v_user)
      returning id into v_enquiry;
      exit;
    exception when unique_violation then
      -- Same idempotency key won a race: return the winner. Otherwise the reference collided: try another.
      if p_idempotency_key is not null and exists (select 1 from crm.enquiries e where e.idempotency_key = p_idempotency_key) then
        return query select e.id, e.reference, e.customer_id, false from crm.enquiries e where e.idempotency_key = p_idempotency_key;
        return;
      end if;
      if attempt = 8 then raise; end if;
    end;
  end loop;

  insert into crm.enquiry_status_history (enquiry_id, from_status, to_status, actor_id) values (v_enquiry, null, 'new', v_user);
  perform core.fn_emit_event('enquiry.created', 'enquiry', v_enquiry, v_unit.id,
    jsonb_build_object('reference', v_reference, 'service', p_service_key, 'source', p_source, 'customer_id', v_customer),
    1, case when v_user is null then 'guest' else 'user' end);

  return query select v_enquiry, v_reference, v_customer, true;
end $$;
revoke execute on function crm.fn_intake_enquiry(text, text, crm.enquiry_source, text, text, text, jsonb, jsonb, uuid) from public;
grant execute on function crm.fn_intake_enquiry(text, text, crm.enquiry_source, text, text, text, jsonb, jsonb, uuid)
  to authenticated, service_role;

-- ---------------------------------------------------------------- transitions (FND-CRM-06)

create table crm.enquiry_transitions (
  from_status crm.enquiry_status not null,
  to_status crm.enquiry_status not null,
  primary key (from_status, to_status)
);
alter table crm.enquiry_transitions enable row level security;
grant select on crm.enquiry_transitions to authenticated, service_role;
create policy enquiry_transitions_read on crm.enquiry_transitions for select to authenticated, service_role using (true);
insert into crm.enquiry_transitions values
  ('new', 'in_progress'), ('new', 'quoted'), ('new', 'won'), ('new', 'lost'), ('new', 'spam'),
  ('in_progress', 'quoted'), ('in_progress', 'won'), ('in_progress', 'lost'), ('in_progress', 'spam'),
  ('quoted', 'in_progress'), ('quoted', 'won'), ('quoted', 'lost'),
  ('lost', 'in_progress'),
  ('spam', 'new');

create or replace function crm.fn_enquiry_transition(p_enquiry uuid, p_to crm.enquiry_status, p_reason text default null)
returns crm.enquiry_status
language plpgsql security definer set search_path = '' as $$
declare
  e crm.enquiries;
begin
  select * into e from crm.enquiries where id = p_enquiry for update;
  if e.id is null then perform core.raise_error('NOT_FOUND', 'Enquiry not found.'); end if;
  perform core.require_permission('crm.enquiry.write', e.business_unit_id);
  if not exists (select 1 from crm.enquiry_transitions t where t.from_status = e.status and t.to_status = p_to) then
    perform core.raise_error('INVALID_TRANSITION', format('An enquiry cannot move from %s to %s.', e.status, p_to));
  end if;
  if p_to in ('lost', 'spam') and nullif(trim(p_reason), '') is null then
    perform core.raise_error('VALIDATION_FAILED', 'Add a reason.');
  end if;
  if e.status in ('lost', 'spam') and nullif(trim(p_reason), '') is null then
    perform core.raise_error('VALIDATION_FAILED', 'Add a reason for reopening.');
  end if;

  update crm.enquiries
  set status = p_to,
      lost_reason = case when p_to = 'lost' then left(trim(p_reason), 500) when p_to = 'in_progress' then null else lost_reason end,
      first_response_at = coalesce(first_response_at, case when p_to <> 'spam' then now() end)
  where id = e.id;
  insert into crm.enquiry_status_history (enquiry_id, from_status, to_status, reason, actor_id)
  values (e.id, e.status, p_to, nullif(left(trim(p_reason), 500), ''), auth.uid());
  -- enquiry.won is consumed by the unit module to create its own record (booking, engagement, requisition).
  perform core.fn_emit_event(case when p_to = 'won' then 'enquiry.won' else 'enquiry.status_changed' end,
    'enquiry', e.id, e.business_unit_id,
    jsonb_build_object('reference', e.reference, 'from', e.status, 'to', p_to, 'service', e.service_key));
  return p_to;
end $$;

create or replace function crm.fn_assign_enquiry(p_enquiry uuid, p_owner uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  e crm.enquiries;
begin
  select * into e from crm.enquiries where id = p_enquiry for update;
  if e.id is null then perform core.raise_error('NOT_FOUND', 'Enquiry not found.'); end if;
  perform core.require_permission('crm.enquiry.write', e.business_unit_id);
  if p_owner is not null and not exists (
    select 1 from core.staff_memberships m join core.role_permissions rp on rp.role_id = m.role_id
    where m.user_id = p_owner and rp.permission_key = 'crm.enquiry.read'
      and (m.business_unit_id is null or m.business_unit_id = e.business_unit_id)) then
    perform core.raise_error('VALIDATION_FAILED', 'That person does not work in this business.');
  end if;
  update crm.enquiries set owner_id = p_owner where id = e.id;
  perform core.fn_emit_event('enquiry.assigned', 'enquiry', e.id, e.business_unit_id,
    jsonb_build_object('reference', e.reference, 'owner_id', p_owner));
end $$;

create or replace function crm.fn_add_note(p_customer uuid, p_unit uuid, p_body text, p_enquiry uuid default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
begin
  if auth.uid() is null then perform core.raise_error('UNAUTHENTICATED'); end if;
  perform core.require_permission('crm.note.write', p_unit);
  if p_enquiry is not null and not exists (
    select 1 from crm.enquiries where id = p_enquiry and customer_id = p_customer and business_unit_id = p_unit) then
    perform core.raise_error('VALIDATION_FAILED', 'That enquiry belongs to another customer or business.');
  end if;
  insert into crm.notes (business_unit_id, customer_id, enquiry_id, body, author_id)
  values (p_unit, p_customer, p_enquiry, trim(p_body), auth.uid()) returning id into v_id;
  perform core.fn_emit_event('note.added', 'customer', p_customer, p_unit, jsonb_build_object('note_id', v_id, 'enquiry_id', p_enquiry));
  return v_id;
end $$;

-- ---------------------------------------------------------------- merge (FND-CRM-03)

-- Moves every reference to p_merge onto p_keep in one transaction, then marks p_merge as merged.
-- Finds referencing columns from the catalogue, so tables added in later migrations are covered too.
create or replace function crm.fn_merge_customers(p_keep uuid, p_merge uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  keep crm.customers;
  gone crm.customers;
  fk record;
  moved jsonb := '{}';
  n bigint;
begin
  perform core.require_permission('crm.merge');
  if p_keep = p_merge then perform core.raise_error('VALIDATION_FAILED', 'Choose two different customers.'); end if;
  -- Lock both rows in a fixed order to avoid deadlocks between concurrent merges.
  perform 1 from crm.customers where id in (p_keep, p_merge) order by id for update;
  select * into keep from crm.customers where id = p_keep;
  select * into gone from crm.customers where id = p_merge;
  if keep.id is null or gone.id is null then perform core.raise_error('NOT_FOUND', 'Customer not found.'); end if;
  if keep.merged_into_id is not null or gone.merged_into_id is not null then
    perform core.raise_error('VALIDATION_FAILED', 'One of these customers was already merged.');
  end if;
  if keep.user_id is not null and gone.user_id is not null then
    perform core.raise_error('VALIDATION_FAILED', 'Both customers have their own sign-in. Ask one to close their account first.');
  end if;

  for fk in
    select ns.nspname as sch, cl.relname as tbl, att.attname as col
    from pg_constraint con
    join pg_class cl on cl.oid = con.conrelid
    join pg_namespace ns on ns.oid = cl.relnamespace
    join pg_attribute att on att.attrelid = con.conrelid and att.attnum = con.conkey[1]
    where con.contype = 'f' and con.confrelid = 'crm.customers'::regclass and array_length(con.conkey, 1) = 1
      and not (ns.nspname = 'crm' and cl.relname in ('customers', 'duplicate_candidates'))
  loop
    execute format('update %I.%I set %I = $1 where %I = $2', fk.sch, fk.tbl, fk.col, fk.col) using p_keep, p_merge;
    get diagnostics n = row_count;
    if n > 0 then moved := moved || jsonb_build_object(fk.sch || '.' || fk.tbl, n); end if;
  end loop;

  update crm.duplicate_candidates set status = 'merged', resolved_by = auth.uid(), resolved_at = now()
  where status = 'open' and (customer_id in (p_keep, p_merge) and possible_duplicate_id in (p_keep, p_merge));
  update crm.duplicate_candidates set customer_id = p_keep where customer_id = p_merge and possible_duplicate_id <> p_keep;
  update crm.duplicate_candidates set possible_duplicate_id = p_keep where possible_duplicate_id = p_merge and customer_id <> p_keep;

  -- Release the merged record's identity first so the verified-contact unique indexes hold.
  update crm.customers set user_id = null, merged_into_id = p_keep, email_verified_at = null, phone_verified_at = null
  where id = p_merge;
  -- Keep the best contact details; verified beats unverified.
  update crm.customers k set
    user_id = coalesce(k.user_id, gone.user_id),
    email = case when k.email_verified_at is null and gone.email_verified_at is not null then gone.email else coalesce(k.email, gone.email) end,
    email_verified_at = coalesce(k.email_verified_at, gone.email_verified_at),
    phone_e164 = case when k.phone_verified_at is null and gone.phone_verified_at is not null then gone.phone_e164 else coalesce(k.phone_e164, gone.phone_e164) end,
    phone_verified_at = coalesce(k.phone_verified_at, gone.phone_verified_at)
  where k.id = p_keep;

  perform audit.fn_log('customer.merged', 'customer', p_keep, null, jsonb_build_object('merged_id', p_merge, 'moved', moved));
  perform core.fn_emit_event('customer.merged', 'customer', p_keep, null, jsonb_build_object('merged_id', p_merge));
  return moved;
end $$;

create or replace function crm.fn_dismiss_duplicate(p_candidate uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform core.require_permission('crm.merge');
  update crm.duplicate_candidates set status = 'dismissed', resolved_by = auth.uid(), resolved_at = now()
  where id = p_candidate and status = 'open';
  if not found then perform core.raise_error('NOT_FOUND', 'That duplicate was already resolved.'); end if;
  perform audit.fn_log('customer.duplicate_dismissed', 'duplicate_candidate', p_candidate, null, '{}');
end $$;

-- Signed-in customer claims records created from their verified email (sign-in proves ownership).
create or replace function crm.fn_link_my_customer() returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_email text := lower(auth.jwt() ->> 'email');
  v_customer uuid;
begin
  if auth.uid() is null or v_email is null then perform core.raise_error('UNAUTHENTICATED'); end if;
  select id into v_customer from crm.customers where user_id = auth.uid() and merged_into_id is null;
  if v_customer is not null then return v_customer; end if;
  select id into v_customer from crm.customers
  where email = v_email and user_id is null and merged_into_id is null
  order by created_at limit 1 for update;
  if v_customer is null then return null; end if;
  update crm.customers set user_id = auth.uid(), email_verified_at = coalesce(email_verified_at, now()) where id = v_customer;
  perform audit.fn_log('customer.linked', 'customer', v_customer, null, '{}');
  return v_customer;
end $$;

revoke execute on function crm.fn_enquiry_transition(uuid, crm.enquiry_status, text), crm.fn_assign_enquiry(uuid, uuid),
  crm.fn_add_note(uuid, uuid, text, uuid), crm.fn_merge_customers(uuid, uuid), crm.fn_dismiss_duplicate(uuid),
  crm.fn_link_my_customer() from public;
grant execute on function crm.fn_enquiry_transition(uuid, crm.enquiry_status, text), crm.fn_assign_enquiry(uuid, uuid),
  crm.fn_add_note(uuid, uuid, text, uuid), crm.fn_merge_customers(uuid, uuid), crm.fn_dismiss_duplicate(uuid),
  crm.fn_link_my_customer() to authenticated, service_role;

-- Inbox view for staff: RLS on the base tables applies (security_invoker).
create view crm.enquiry_inbox with (security_invoker = true) as
  select e.id, e.reference, e.business_unit_id, u.slug as unit_slug, u.name as unit_name, e.service_key, e.source, e.status,
         e.owner_id, e.due_at, e.first_response_at, e.created_at, c.id as customer_id, c.full_name as customer_name,
         (e.status in ('new', 'in_progress') and e.due_at < now() and e.first_response_at is null) as overdue
  from crm.enquiries e
  join core.business_units u on u.id = e.business_unit_id
  join crm.customers c on c.id = e.customer_id;
grant select on crm.enquiry_inbox to authenticated, service_role;
