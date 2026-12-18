-- FND-EVT-01..05: transactional outbox and a per-consumer delivery queue (D-020).

create table core.domain_events (
  id uuid primary key default core.uuid_v7(),
  type text not null check (type ~ '^[a-z_]+(\.[a-z_]+)+$'),
  version int not null default 1 check (version > 0),
  business_unit_id uuid,
  aggregate_type text not null,
  aggregate_id uuid not null,
  actor_type text not null check (actor_type in ('user', 'system', 'guest', 'provider')),
  actor_id uuid,
  correlation_id uuid,
  payload jsonb not null default '{}',
  occurred_at timestamptz not null default now()
);
create index domain_events_aggregate_idx on core.domain_events (aggregate_type, aggregate_id, occurred_at);
create index domain_events_occurred_idx on core.domain_events (occurred_at);

-- FND-EVT-02: payloads carry IDs and references only. Reject keys that suggest personal or private text, at any depth.
create or replace function core.jsonb_has_pii_key(j jsonb) returns boolean
language plpgsql immutable set search_path = '' as $$
declare
  k text;
  v jsonb;
  banned text[] := array['name', 'full_name', 'first_name', 'last_name', 'email', 'phone', 'phone_e164', 'address',
                         'landmark', 'note', 'notes', 'body', 'message', 'text', 'comment', 'cv', 'dob', 'access_notes'];
begin
  if jsonb_typeof(j) = 'object' then
    for k, v in select * from jsonb_each(j) loop
      if lower(k) = any (banned) then return true; end if;
      if core.jsonb_has_pii_key(v) then return true; end if;
    end loop;
  elsif jsonb_typeof(j) = 'array' then
    for v in select * from jsonb_array_elements(j) loop
      if core.jsonb_has_pii_key(v) then return true; end if;
    end loop;
  end if;
  return false;
end $$;
alter table core.domain_events add constraint domain_events_payload_no_pii check (not core.jsonb_has_pii_key(payload));

create or replace function core.tg_events_immutable() returns trigger
language plpgsql set search_path = '' as $$
begin
  raise exception using message = 'EVENTS_IMMUTABLE', errcode = '42501';
end $$;
create trigger domain_events_immutable before update or delete on core.domain_events for each row execute function core.tg_events_immutable();

alter table core.domain_events enable row level security;
revoke all on core.domain_events from public, anon, authenticated;
grant select on core.domain_events to service_role;

-- Consumers and their delivery state.
create table core.consumers (
  name text primary key check (name ~ '^[a-z_]+$'),
  event_types text[],               -- null means every event type
  active boolean not null default true
);
create table core.event_deliveries (
  consumer text not null references core.consumers (name),
  event_id uuid not null references core.domain_events (id),
  status text not null default 'pending' check (status in ('pending', 'processing', 'done', 'dead')),
  attempts int not null default 0,
  next_attempt_at timestamptz not null default now(),
  locked_until timestamptz,
  last_error text,
  processed_at timestamptz,
  primary key (consumer, event_id)
);
create index event_deliveries_ready_idx on core.event_deliveries (consumer, next_attempt_at) where status in ('pending', 'processing');
alter table core.consumers enable row level security;
alter table core.event_deliveries enable row level security;
revoke all on core.consumers, core.event_deliveries from public, anon, authenticated;
grant select on core.consumers, core.event_deliveries to service_role;

insert into core.consumers (name, event_types) values ('notification_router', null);

create or replace function core.tg_fan_out_event() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into core.event_deliveries (consumer, event_id)
  select c.name, new.id from core.consumers c
  where c.active and (c.event_types is null or new.type = any (c.event_types));
  return new;
end $$;
create trigger domain_events_fan_out after insert on core.domain_events for each row execute function core.tg_fan_out_event();

-- Called by transition functions inside the same transaction as the business change (FND-EVT-01).
create or replace function core.fn_emit_event(
  p_type text,
  p_aggregate_type text,
  p_aggregate_id uuid,
  p_unit uuid default null,
  p_payload jsonb default '{}',
  p_version int default 1,
  p_actor_type text default null
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
  v_actor uuid := auth.uid();
begin
  insert into core.domain_events (type, version, business_unit_id, aggregate_type, aggregate_id, actor_type, actor_id, correlation_id, payload)
  values (p_type, p_version, p_unit, p_aggregate_type, p_aggregate_id,
          coalesce(p_actor_type, case when v_actor is null then 'system' else 'user' end), v_actor,
          nullif(current_setting('app.correlation_id', true), '')::uuid, coalesce(p_payload, '{}'))
  returning id into v_id;
  return v_id;
end $$;
revoke execute on function core.fn_emit_event(text, text, uuid, uuid, jsonb, int, text) from public;
grant execute on function core.fn_emit_event(text, text, uuid, uuid, jsonb, int, text) to service_role;

-- Worker API (FND-EVT-03, FND-EVT-04). SKIP LOCKED: two workers never hold the same delivery.
create or replace function core.fn_claim_events(p_consumer text, p_limit int default 20, p_visibility interval default '2 minutes')
returns table (event_id uuid, type text, version int, business_unit_id uuid, aggregate_type text, aggregate_id uuid,
               payload jsonb, occurred_at timestamptz, attempts int)
language sql security definer set search_path = '' as $$
  with ready as (
    select d.consumer, d.event_id from core.event_deliveries d
    where d.consumer = p_consumer and d.status in ('pending', 'processing') and d.next_attempt_at <= now()
      and (d.locked_until is null or d.locked_until < now())
    order by d.next_attempt_at
    for update skip locked
    limit p_limit
  ), claimed as (
    update core.event_deliveries d set status = 'processing', locked_until = now() + p_visibility, attempts = d.attempts + 1
    from ready r where d.consumer = r.consumer and d.event_id = r.event_id
    returning d.event_id, d.attempts
  )
  select e.id, e.type, e.version, e.business_unit_id, e.aggregate_type, e.aggregate_id, e.payload, e.occurred_at, c.attempts
  from claimed c join core.domain_events e on e.id = c.event_id
  order by e.occurred_at
$$;

create or replace function core.fn_complete_event(p_consumer text, p_event uuid) returns void
language sql security definer set search_path = '' as $$
  update core.event_deliveries set status = 'done', processed_at = now(), locked_until = null, last_error = null
  where consumer = p_consumer and event_id = p_event
$$;

-- Backoff after attempt n: 1, 5, 15, 60 minutes, then dead letter (FND-EVT-04).
create or replace function core.fn_fail_event(p_consumer text, p_event uuid, p_error text) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_attempts int;
  v_backoff int[] := array[1, 5, 15, 60];
  v_status text;
begin
  select attempts into v_attempts from core.event_deliveries where consumer = p_consumer and event_id = p_event for update;
  if v_attempts is null then perform core.raise_error('NOT_FOUND'); end if;
  if v_attempts > array_length(v_backoff, 1) then
    v_status := 'dead';
    update core.event_deliveries set status = 'dead', locked_until = null, last_error = left(p_error, 2000)
    where consumer = p_consumer and event_id = p_event;
  else
    v_status := 'pending';
    update core.event_deliveries
    set status = 'pending', locked_until = null, last_error = left(p_error, 2000),
        next_attempt_at = now() + make_interval(mins => v_backoff[v_attempts])
    where consumer = p_consumer and event_id = p_event;
  end if;
  return v_status;
end $$;

revoke execute on function core.fn_claim_events(text, int, interval), core.fn_complete_event(text, uuid), core.fn_fail_event(text, uuid, text) from public;
grant execute on function core.fn_claim_events(text, int, interval), core.fn_complete_event(text, uuid), core.fn_fail_event(text, uuid, text) to service_role;

create view core.dead_letter_events with (security_invoker = true) as
  select d.consumer, d.event_id, e.type, e.aggregate_type, e.aggregate_id, d.attempts, d.last_error, e.occurred_at
  from core.event_deliveries d join core.domain_events e on e.id = d.event_id
  where d.status = 'dead';
grant select on core.dead_letter_events to service_role;
