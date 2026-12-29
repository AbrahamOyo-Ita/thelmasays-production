-- D-077: a designed ticket per event, and the log that makes every customer email send once.

-- ---------------------------------------------------------------- ticket style (EVT-005)
alter table evt.events add column ticket_style text not null default 'signature'
  check (ticket_style in ('signature', 'blush', 'midnight', 'porcelain'));

-- The picnic is a daytime, outdoor event: its tickets use the blush colourway.
update evt.events set ticket_style = 'blush' where slug = 'vision-board-picnic';

create or replace function evt.fn_set_ticket_style(p_event uuid, p_style text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_unit uuid := (select business_unit_id from evt.events where id = p_event);
begin
  if v_unit is null then perform core.raise_error('NOT_FOUND', 'Event not found.'); end if;
  perform core.require_permission('events.manage', v_unit);
  if p_style is null or p_style not in ('signature', 'blush', 'midnight', 'porcelain') then
    perform core.raise_error('VALIDATION_FAILED', 'Choose one of the ticket styles.');
  end if;
  update evt.events set ticket_style = p_style where id = p_event;
  perform audit.fn_log('event.updated', 'event', p_event, v_unit, jsonb_build_object('ticket_style', p_style));
end $$;
revoke execute on function evt.fn_set_ticket_style(uuid, text) from public, anon;
grant execute on function evt.fn_set_ticket_style(uuid, text) to authenticated, service_role;

-- The ticket page now draws the event's own design: its theme line, host and colourway.
create or replace function evt.fn_ticket_by_token(p_hash bytea) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('reference', o.reference, 'status', t.status, 'used_at', t.used_at, 'attendee', a.full_name, 'ticket_type', tt.name,
    'event', e.name, 'venue', e.venue, 'address', e.address, 'starts_at', e.starts_at, 'ends_at', e.ends_at, 'slug', e.slug,
    'theme', e.theme, 'ticket_style', e.ticket_style, 'host', u.name)
  from evt.tickets t join evt.orders o on o.id = t.order_id join evt.event_attendees a on a.id = t.attendee_id
  join evt.ticket_types tt on tt.id = t.ticket_type_id join evt.events e on e.id = t.event_id
  join core.business_units u on u.id = e.business_unit_id
  where t.token_hash = p_hash
$$;

-- ---------------------------------------------------------------- customer email log (PRD section 15, Email)
-- One row per email the dispatcher sends from a domain event or a reminder. The unique key is the guarantee that a
-- customer never gets the same email twice, even when two cron runs overlap. No addresses or names are stored.
create table ntf.customer_emails (
  id uuid primary key default core.uuid_v7(),
  dedupe_key text not null unique check (char_length(dedupe_key) between 3 and 200),
  template text not null check (template ~ '^[a-z0-9_]+$' and char_length(template) <= 60),
  version int not null default 1 check (version > 0),
  event_id uuid references core.domain_events (id),
  record_type text not null check (record_type ~ '^[a-z_]+$'),
  record_id uuid not null,
  status text not null default 'sending' check (status in ('sending', 'sent', 'failed', 'skipped')),
  attempts int not null default 1 check (attempts between 1 and 10),
  error_code text check (char_length(error_code) <= 80),
  provider_id text check (char_length(provider_id) <= 200),
  attempted_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger customer_emails_updated before update on ntf.customer_emails for each row execute function core.tg_set_updated_at();
create index customer_emails_record_idx on ntf.customer_emails (record_type, record_id);
create index customer_emails_event_idx on ntf.customer_emails (event_id) where event_id is not null;
create index domain_events_type_time_idx on core.domain_events (type, occurred_at);

alter table ntf.customer_emails enable row level security;
-- No policies on purpose: only the server's service role reads or writes the log.
revoke all on ntf.customer_emails from public, anon, authenticated;
grant select, insert, update on ntf.customer_emails to service_role;

-- Claims one email. A row that failed is retried up to 3 times, at most every 10 minutes. Returns null when another
-- run has it, it was sent, or it gave up.
create or replace function ntf.fn_claim_customer_email(p_key text, p_template text, p_event uuid, p_record_type text, p_record_id uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
begin
  insert into ntf.customer_emails (dedupe_key, template, event_id, record_type, record_id)
  values (p_key, p_template, p_event, p_record_type, p_record_id)
  on conflict (dedupe_key) do update set status = 'sending', attempts = ntf.customer_emails.attempts + 1, attempted_at = now()
    where ntf.customer_emails.status = 'failed' and ntf.customer_emails.attempts < 3
      and ntf.customer_emails.attempted_at < now() - interval '10 minutes'
  returning id into v_id;
  return v_id;
end $$;

create or replace function ntf.fn_finish_customer_email(p_id uuid, p_status text, p_error text default null, p_provider_id text default null) returns void
language sql security definer set search_path = '' as $$
  update ntf.customer_emails set status = p_status, error_code = left(p_error, 80), provider_id = left(p_provider_id, 200)
  where id = p_id and p_status in ('sent', 'failed', 'skipped');
$$;

revoke execute on function ntf.fn_claim_customer_email(text, text, uuid, text, uuid), ntf.fn_finish_customer_email(uuid, text, text, text) from public, anon, authenticated;
grant execute on function ntf.fn_claim_customer_email(text, text, uuid, text, uuid), ntf.fn_finish_customer_email(uuid, text, text, text) to service_role;
