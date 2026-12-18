-- NTF-001..012 (PRD section 15): notifications come only from committed domain events.
-- Router: event -> rules -> one notification per recipient. Dispatcher: one push delivery per device.
-- Rules are data (principle 9). Push text never carries names or amounts (NTF-003).

-- ---------------------------------------------------------------- rules
create table ntf.rules (
  id uuid primary key default core.uuid_v7(),
  event_type text not null check (event_type ~ '^[a-z_]+(\.[a-z_]+)+$'),
  category text not null check (category ~ '^[a-z_]+$'),
  priority text not null check (priority in ('critical', 'high', 'normal', 'low')),
  audience text not null check (audience in ('permission', 'customer', 'assignee')),
  permission_key text references core.permissions (key),
  title text not null check (char_length(title) between 3 and 80),
  body text not null default '' check (char_length(body) <= 120),
  deep_link text not null,
  ttl interval check (ttl is null or ttl > interval '0'),
  active boolean not null default true,
  unique (event_type, category, audience),
  check ((audience = 'permission') = (permission_key is not null)),
  -- Staff alerts open inside the admin; customer alerts inside the account area.
  check (case when audience = 'customer' then deep_link ~ '^/account' else deep_link ~ '^/admin' end),
  -- NTF-003: templates may only use these placeholders, and never a currency figure.
  check ((title || ' ' || body || ' ' || deep_link) !~ '\{(?!(unit|reference|id|invoice_id)\})'),
  check ((title || ' ' || body) !~ '(₦|NGN|kobo)')
);

alter table ntf.rules enable row level security;
revoke all on ntf.rules from public, anon, authenticated;
grant select on ntf.rules to authenticated;
grant select, insert, update on ntf.rules to service_role;
create policy rules_read on ntf.rules for select to authenticated using (core.auth_has_permission('notifications.manage'));

insert into ntf.rules (event_type, category, priority, audience, permission_key, title, body, deep_link, ttl) values
  ('enquiry.created', 'enquiry', 'high', 'permission', 'crm.enquiry.read', 'New enquiry. {unit}.', 'Tap to review {reference}.', '/admin/enquiries/{id}', null),
  ('enquiry.assigned', 'enquiry', 'high', 'assignee', null, 'Enquiry assigned to you. {unit}.', 'Tap to open {reference}.', '/admin/enquiries/{id}', null),
  ('bank_transfer.submitted', 'payment', 'high', 'permission', 'finance.offline.approve', 'Transfer receipt to check. {unit}.', 'Confirm {reference} against your bank.', '/admin/finance/transfers/{id}', null),
  ('payment.succeeded', 'payment', 'normal', 'permission', 'finance.read', 'Payment received. {unit}.', 'Tap to see Finance.', '/admin/finance', null),
  ('payment.exception', 'payment', 'critical', 'permission', 'finance.read', 'Payment needs attention. {unit}.', 'Tap to review {reference}.', '/admin/finance', null),
  ('refund.requested', 'refund', 'high', 'permission', 'finance.refund.approve', 'Refund to approve. {unit}.', 'Tap to decide.', '/admin', interval '7 days'),
  ('bank_transfer.approved', 'payment', 'high', 'customer', null, 'Payment approved. {unit}.', 'We confirmed your transfer {reference}.', '/account/notifications', null),
  ('bank_transfer.rejected', 'payment', 'high', 'customer', null, 'We could not confirm your transfer. {unit}.', 'Open your payment link to see why.', '/account/notifications', null),
  ('invoice.issued', 'payment', 'normal', 'customer', null, 'New invoice. {unit}.', 'Open your payment link to pay.', '/account/notifications', null);

-- ---------------------------------------------------------------- notifications (the inbox)
create table ntf.notifications (
  id uuid primary key default core.uuid_v7(),
  event_id uuid not null references core.domain_events (id),
  recipient_id uuid not null references auth.users (id) on delete cascade,
  audience text not null check (audience in ('staff', 'customer')),
  business_unit_id uuid references core.business_units (id),
  category text not null,
  priority text not null check (priority in ('critical', 'high', 'normal', 'low')),
  title text not null,
  body text not null default '',
  deep_link text not null check (deep_link ~ '^/(admin|account)[A-Za-z0-9/_?=&.-]*$'),
  tag text not null,
  -- What the dispatcher decided for push (NTF-001, NTF-005, NTF-011).
  push text not null default 'none' check (push in ('send', 'held', 'none', 'summary', 'collapsed')),
  expires_at timestamptz,
  created_at timestamptz not null default now(),
  read_at timestamptz,
  opened_at timestamptz,
  unique (event_id, recipient_id, category)
);
create index notifications_recipient_idx on ntf.notifications (recipient_id, created_at desc);
create index notifications_unread_idx on ntf.notifications (recipient_id) where read_at is null;

-- ---------------------------------------------------------------- devices and preferences
create table ntf.push_subscriptions (
  id uuid primary key default core.uuid_v7(),
  user_id uuid not null references auth.users (id) on delete cascade,
  endpoint text not null unique check (endpoint ~ '^https://' and char_length(endpoint) <= 1000),
  p256dh text not null check (char_length(p256dh) between 40 and 200),
  auth_secret text not null check (char_length(auth_secret) between 10 and 100),
  device_label text check (char_length(device_label) <= 80),
  created_at timestamptz not null default now(),
  last_success_at timestamptz,
  revoked_at timestamptz,
  revoked_reason text check (revoked_reason in ('removed', 'gone', 'signed_out'))
);
create index push_subscriptions_user_idx on ntf.push_subscriptions (user_id) where revoked_at is null;

create table ntf.preferences (
  user_id uuid primary key references auth.users (id) on delete cascade,
  quiet_start time not null default '22:00',
  quiet_end time not null default '07:00',
  high_in_quiet boolean not null default false,  -- NTF-005: High delivers in quiet hours unless the person opts in
  digest boolean not null default true,
  updated_at timestamptz not null default now()
);

-- NTF-010: per unit (null = every unit), per category (null = every category), per channel.
create table ntf.channel_preferences (
  user_id uuid not null references auth.users (id) on delete cascade,
  business_unit_id uuid references core.business_units (id) on delete cascade,
  category text check (category ~ '^[a-z_]+$'),
  channel text not null check (channel in ('push')),
  enabled boolean not null,
  unique nulls not distinct (user_id, business_unit_id, category, channel)
);

-- ---------------------------------------------------------------- deliveries
create table ntf.deliveries (
  id uuid primary key default core.uuid_v7(),
  notification_id uuid not null references ntf.notifications (id) on delete cascade,
  channel text not null default 'push' check (channel in ('push')),
  subscription_id uuid not null references ntf.push_subscriptions (id) on delete cascade,
  status text not null default 'queued'
    check (status in ('queued', 'sending', 'accepted', 'held', 'digested', 'collapsed', 'expired', 'revoked', 'dead')),
  summary boolean not null default false,
  attempts int not null default 0,
  next_attempt_at timestamptz not null default now(),
  locked_until timestamptz,
  last_error text,
  accepted_at timestamptz,
  created_at timestamptz not null default now(),
  unique (notification_id, channel, subscription_id)
);
create index deliveries_ready_idx on ntf.deliveries (next_attempt_at) where status in ('queued', 'sending');

create table ntf.digests (
  user_id uuid not null references auth.users (id) on delete cascade,
  local_date date not null,
  item_count int not null default 0,
  sent_at timestamptz not null default now(),
  primary key (user_id, local_date)
);

-- ---------------------------------------------------------------- RLS: people see only their own
alter table ntf.notifications enable row level security;
alter table ntf.push_subscriptions enable row level security;
alter table ntf.preferences enable row level security;
alter table ntf.channel_preferences enable row level security;
alter table ntf.deliveries enable row level security;
alter table ntf.digests enable row level security;
revoke all on ntf.notifications, ntf.push_subscriptions, ntf.preferences, ntf.channel_preferences, ntf.deliveries, ntf.digests
  from public, anon, authenticated;
grant usage on schema ntf to authenticated, service_role;
grant select on ntf.notifications, ntf.preferences, ntf.channel_preferences, ntf.deliveries to authenticated;
grant select (id, user_id, device_label, created_at, last_success_at, revoked_at, revoked_reason) on ntf.push_subscriptions to authenticated;
grant select on ntf.notifications, ntf.push_subscriptions, ntf.preferences, ntf.channel_preferences, ntf.deliveries, ntf.digests to service_role;

create policy own_notifications on ntf.notifications for select to authenticated using (recipient_id = auth.uid());
create policy own_subscriptions on ntf.push_subscriptions for select to authenticated using (user_id = auth.uid());
create policy own_preferences on ntf.preferences for select to authenticated using (user_id = auth.uid());
create policy own_channel_preferences on ntf.channel_preferences for select to authenticated using (user_id = auth.uid());
create policy own_deliveries on ntf.deliveries for select to authenticated
  using (exists (select 1 from ntf.notifications n where n.id = notification_id and n.recipient_id = auth.uid()));

-- ---------------------------------------------------------------- push plan (NTF-001, NTF-005, NTF-010)
create or replace function ntf.in_quiet_hours(p_local time, p_start time, p_end time) returns boolean
language sql immutable set search_path = '' as $$
  select case when p_start = p_end then false
              when p_start < p_end then p_local >= p_start and p_local < p_end
              else p_local >= p_start or p_local < p_end end
$$;

create or replace function ntf.fn_push_plan(p_user uuid, p_unit uuid, p_category text, p_priority text, p_at timestamptz default now())
returns text
language plpgsql stable security definer set search_path = '' as $$
declare
  v_enabled boolean;
  p ntf.preferences;
begin
  if p_priority = 'low' then return 'none'; end if;        -- inbox and digest only
  if p_priority = 'critical' then return 'send'; end if;   -- always delivers
  select cp.enabled into v_enabled from ntf.channel_preferences cp
  where cp.user_id = p_user and cp.channel = 'push'
    and (cp.business_unit_id is null or cp.business_unit_id is not distinct from p_unit)
    and (cp.category is null or cp.category = p_category)
  order by (cp.business_unit_id is not null) desc, (cp.category is not null) desc
  limit 1;
  if not coalesce(v_enabled, p_priority = 'high') then return 'none'; end if;
  select * into p from ntf.preferences where user_id = p_user;
  if ntf.in_quiet_hours((p_at at time zone 'Africa/Lagos')::time, coalesce(p.quiet_start, '22:00'), coalesce(p.quiet_end, '07:00'))
     and (p_priority = 'normal' or coalesce(p.high_in_quiet, false)) then
    return 'held';
  end if;
  return 'send';
end $$;

-- ---------------------------------------------------------------- dispatcher (NTF-011 burst control)
create or replace function ntf.fn_dispatch(p_notification uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare
  n ntf.notifications;
  v_plan text;
begin
  select * into n from ntf.notifications where id = p_notification for update;
  v_plan := ntf.fn_push_plan(n.recipient_id, n.business_unit_id, n.category, n.priority);
  if v_plan = 'send' and n.priority <> 'critical' and (
    select count(*) from ntf.notifications o
    where o.recipient_id = n.recipient_id and o.category = n.category and o.id <> n.id
      and o.push in ('send', 'summary') and o.created_at > now() - interval '10 minutes') >= 5 then
    -- More than 5 in 10 minutes: one summary push, then quiet until the window passes.
    v_plan := case when exists (
      select 1 from ntf.notifications o
      where o.recipient_id = n.recipient_id and o.category = n.category and o.id <> n.id
        and o.push = 'summary' and o.created_at > now() - interval '10 minutes') then 'collapsed' else 'summary' end;
  end if;
  update ntf.notifications set push = v_plan where id = n.id;
  if v_plan in ('send', 'summary', 'held', 'collapsed') then
    insert into ntf.deliveries (notification_id, subscription_id, status, summary)
    select n.id, s.id, case v_plan when 'held' then 'held' when 'collapsed' then 'collapsed' else 'queued' end, v_plan = 'summary'
    from ntf.push_subscriptions s
    where s.user_id = n.recipient_id and s.revoked_at is null
    on conflict do nothing;
  end if;
  return v_plan;
end $$;

-- ---------------------------------------------------------------- router (NTF-002: recipients resolve now)
create or replace function ntf.render(p_template text, p_unit text, p_reference text, p_id uuid, p_invoice text) returns text
language sql immutable set search_path = '' as $$
  select replace(replace(replace(replace(p_template,
    '{unit}', coalesce(p_unit, 'ThelmaSays')),
    '{reference}', coalesce(p_reference, '')),
    '{id}', p_id::text),
    '{invoice_id}', coalesce(p_invoice, ''))
$$;

create or replace function ntf.fn_route_event(p_event uuid) returns int
language plpgsql security definer set search_path = '' as $$
declare
  e core.domain_events;
  r ntf.rules;
  v_unit text;
  v_ref text;
  v_actor uuid;
  v_user uuid;
  v_id uuid;
  v_count int := 0;
begin
  select * into e from core.domain_events where id = p_event;
  if not found then perform core.raise_error('NOT_FOUND', 'Event not found.'); end if;
  select name into v_unit from core.business_units where id = e.business_unit_id;
  -- References are generated codes; anything else is dropped so it can never reach a push.
  v_ref := case when e.payload ->> 'reference' ~ '^[A-Z]{2,3}-[A-Z0-9-]{4,16}$' then e.payload ->> 'reference' end;
  v_actor := case when e.actor_type = 'user' then e.actor_id end;

  for r in select * from ntf.rules where active and event_type = e.type order by category, audience loop
    for v_user in
      select distinct m.user_id from core.staff_memberships m
      join core.role_permissions rp on rp.role_id = m.role_id
      where r.audience = 'permission' and rp.permission_key = r.permission_key
        and (m.business_unit_id is null or m.business_unit_id is not distinct from e.business_unit_id)
      union
      select c.user_id from crm.customers c
      where r.audience = 'customer' and c.user_id is not null
        and c.id = case when e.payload ->> 'customer_id' ~ '^[0-9a-f-]{36}$' then (e.payload ->> 'customer_id')::uuid end
      union
      select m.user_id from core.staff_memberships m
      where r.audience = 'assignee'
        and m.user_id = case when e.payload ->> 'owner_id' ~ '^[0-9a-f-]{36}$' then (e.payload ->> 'owner_id')::uuid end
    loop
      continue when v_user is not distinct from v_actor;  -- nobody is alerted about their own action
      insert into ntf.notifications (event_id, recipient_id, audience, business_unit_id, category, priority, title, body, deep_link, tag, expires_at)
      values (e.id, v_user, case when r.audience = 'customer' then 'customer' else 'staff' end, e.business_unit_id, r.category, r.priority,
              ntf.render(r.title, v_unit, v_ref, e.aggregate_id, e.payload ->> 'invoice_id'),
              ntf.render(r.body, v_unit, v_ref, e.aggregate_id, e.payload ->> 'invoice_id'),
              ntf.render(r.deep_link, v_unit, v_ref, e.aggregate_id, e.payload ->> 'invoice_id'),
              r.category || ':' || e.aggregate_id,
              case when r.ttl is null then null else e.occurred_at + r.ttl end)
      on conflict (event_id, recipient_id, category) do nothing
      returning id into v_id;
      if v_id is not null then
        perform ntf.fn_dispatch(v_id);
        v_count := v_count + 1;
      end if;
    end loop;
  end loop;
  return v_count;
end $$;

-- ---------------------------------------------------------------- sender API (NTF-004, NTF-007, NTF-008)
create or replace function ntf.fn_claim_deliveries(p_limit int default 50)
returns table (delivery_id uuid, notification_id uuid, endpoint text, p256dh text, auth_secret text, title text, body text,
               tag text, priority text, summary boolean, expires_at timestamptz, attempts int)
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
begin
  -- NTF-008: expired items never send.
  update ntf.deliveries d set status = 'expired', locked_until = null
  from ntf.notifications n
  where n.id = d.notification_id and d.status in ('queued', 'sending') and n.expires_at is not null and n.expires_at <= now();
  -- NTF-002: a staff member who lost access gets nothing, even if the alert was routed before.
  update ntf.deliveries d set status = 'revoked', locked_until = null
  from ntf.notifications n
  where n.id = d.notification_id and d.status in ('queued', 'sending') and n.audience = 'staff'
    and not exists (select 1 from core.staff_memberships m where m.user_id = n.recipient_id);

  return query
  with ready as (
    select d.id from ntf.deliveries d
    join ntf.push_subscriptions s on s.id = d.subscription_id and s.revoked_at is null
    where d.status in ('queued', 'sending') and d.next_attempt_at <= now()
      and (d.locked_until is null or d.locked_until < now())
    order by d.next_attempt_at
    for update of d skip locked
    limit p_limit
  ), claimed as (
    update ntf.deliveries d set status = 'sending', attempts = d.attempts + 1, locked_until = now() + interval '2 minutes'
    from ready r where d.id = r.id
    returning d.id, d.notification_id, d.subscription_id, d.summary, d.attempts
  )
  select c.id, c.notification_id, s.endpoint, s.p256dh, s.auth_secret, n.title, n.body, n.tag, n.priority, c.summary, n.expires_at, c.attempts
  from claimed c
  join ntf.notifications n on n.id = c.notification_id
  join ntf.push_subscriptions s on s.id = c.subscription_id;
end $$;

-- p_outcome: accepted (push service took it), gone (404 or 410: device unsubscribed), error (retry).
create or replace function ntf.fn_delivery_result(p_delivery uuid, p_outcome text, p_error text default null) returns text
language plpgsql security definer set search_path = '' as $$
declare
  d ntf.deliveries;
  v_backoff interval[] := array[interval '30 seconds', interval '2 minutes', interval '10 minutes', interval '1 hour'];
begin
  select * into d from ntf.deliveries where id = p_delivery for update;
  if not found then perform core.raise_error('NOT_FOUND', 'Delivery not found.'); end if;
  if d.status <> 'sending' then return d.status; end if;
  if p_outcome = 'accepted' then
    update ntf.deliveries set status = 'accepted', accepted_at = now(), locked_until = null, last_error = null where id = d.id;
    update ntf.push_subscriptions set last_success_at = now() where id = d.subscription_id;
    return 'accepted';
  elsif p_outcome = 'gone' then
    update ntf.push_subscriptions set revoked_at = now(), revoked_reason = 'gone' where id = d.subscription_id and revoked_at is null;
    update ntf.deliveries set status = 'revoked', locked_until = null, last_error = left(p_error, 500)
    where subscription_id = d.subscription_id and status in ('queued', 'sending');
    return 'revoked';
  elsif p_outcome = 'error' then
    if d.attempts > array_length(v_backoff, 1) then
      update ntf.deliveries set status = 'dead', locked_until = null, last_error = left(p_error, 500) where id = d.id;
      return 'dead';
    end if;
    update ntf.deliveries set status = 'queued', locked_until = null, last_error = left(p_error, 500),
      next_attempt_at = now() + v_backoff[d.attempts] where id = d.id;
    return 'queued';
  end if;
  perform core.raise_error('VALIDATION_FAILED', 'Unknown delivery outcome.');
  return null;
end $$;

-- ---------------------------------------------------------------- digest (NTF-006)
create or replace function ntf.fn_digest_candidates(p_at timestamptz default now()) returns table (user_id uuid, email text)
language sql stable security definer set search_path = '' as $$
  select u.id, u.email::text
  from auth.users u
  left join ntf.preferences p on p.user_id = u.id
  where coalesce(p.digest, true) and u.email is not null
    and (p_at at time zone 'Africa/Lagos')::time >= '07:00'
    and not exists (select 1 from ntf.digests g where g.user_id = u.id and g.local_date = (p_at at time zone 'Africa/Lagos')::date)
    and exists (
      select 1 from ntf.notifications n
      where n.recipient_id = u.id and n.read_at is null and (n.push = 'held' or n.priority = 'low')
        and n.created_at > coalesce((select max(g.sent_at) from ntf.digests g where g.user_id = u.id), p_at - interval '1 day'))
$$;

-- Marks today's digest as taken (once per person per day) and returns its items, grouped by unit by the caller.
create or replace function ntf.fn_take_digest(p_user uuid, p_at timestamptz default now())
returns table (unit_name text, title text, deep_link text, created_at timestamptz)
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare
  v_since timestamptz;
  v_day date := (p_at at time zone 'Africa/Lagos')::date;
  v_ids uuid[];
begin
  select max(g.sent_at) into v_since from ntf.digests g where g.user_id = p_user;
  insert into ntf.digests (user_id, local_date) values (p_user, v_day) on conflict do nothing;
  if not found then return; end if;
  select array_agg(n.id) into v_ids from ntf.notifications n
  where n.recipient_id = p_user and n.read_at is null and (n.push = 'held' or n.priority = 'low')
    and n.created_at > coalesce(v_since, p_at - interval '1 day');
  update ntf.digests set item_count = coalesce(array_length(v_ids, 1), 0) where user_id = p_user and local_date = v_day;
  update ntf.deliveries set status = 'digested' where notification_id = any (v_ids) and status = 'held';
  return query
    select coalesce(b.name, 'ThelmaSays'), n.title, n.deep_link, n.created_at
    from ntf.notifications n left join core.business_units b on b.id = n.business_unit_id
    where n.id = any (v_ids)
    order by 1, n.created_at;
end $$;

-- ---------------------------------------------------------------- the person's own actions
create or replace function ntf.fn_mark_read(p_ids uuid[] default null) returns int
language plpgsql security definer set search_path = '' as $$
declare v_count int;
begin
  if auth.uid() is null then perform core.raise_error('UNAUTHENTICATED'); end if;
  update ntf.notifications set read_at = now()
  where recipient_id = auth.uid() and read_at is null and (p_ids is null or id = any (p_ids));
  get diagnostics v_count = row_count;
  return v_count;
end $$;

-- Opening from a push or the inbox: records opened (NTF-009) and returns where to go. Null when not yours.
create or replace function ntf.fn_open(p_id uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare v_link text;
begin
  if auth.uid() is null then perform core.raise_error('UNAUTHENTICATED'); end if;
  update ntf.notifications set opened_at = coalesce(opened_at, now()), read_at = coalesce(read_at, now())
  where id = p_id and recipient_id = auth.uid()
  returning deep_link into v_link;
  return v_link;
end $$;

create or replace function ntf.fn_save_push_subscription(p_endpoint text, p_p256dh text, p_auth text, p_label text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  if auth.uid() is null then perform core.raise_error('UNAUTHENTICATED'); end if;
  -- One browser, one owner: signing in as someone else on the same device moves the subscription.
  insert into ntf.push_subscriptions (user_id, endpoint, p256dh, auth_secret, device_label)
  values (auth.uid(), p_endpoint, p_p256dh, p_auth, nullif(trim(p_label), ''))
  on conflict (endpoint) do update
    set user_id = excluded.user_id, p256dh = excluded.p256dh, auth_secret = excluded.auth_secret,
        device_label = excluded.device_label, revoked_at = null, revoked_reason = null
  returning id into v_id;
  return v_id;
end $$;

create or replace function ntf.fn_remove_push_subscription(p_id uuid, p_reason text default 'removed') returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then perform core.raise_error('UNAUTHENTICATED'); end if;
  update ntf.push_subscriptions set revoked_at = now(), revoked_reason = p_reason
  where id = p_id and user_id = auth.uid() and revoked_at is null;
  return found;
end $$;

create or replace function ntf.fn_remove_push_endpoint(p_endpoint text) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then perform core.raise_error('UNAUTHENTICATED'); end if;
  update ntf.push_subscriptions set revoked_at = now(), revoked_reason = 'removed'
  where endpoint = p_endpoint and user_id = auth.uid() and revoked_at is null;
  return found;
end $$;

create or replace function ntf.fn_save_preferences(p_quiet_start time, p_quiet_end time, p_high_in_quiet boolean, p_digest boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then perform core.raise_error('UNAUTHENTICATED'); end if;
  insert into ntf.preferences (user_id, quiet_start, quiet_end, high_in_quiet, digest)
  values (auth.uid(), p_quiet_start, p_quiet_end, p_high_in_quiet, p_digest)
  on conflict (user_id) do update set quiet_start = excluded.quiet_start, quiet_end = excluded.quiet_end,
    high_in_quiet = excluded.high_in_quiet, digest = excluded.digest, updated_at = now();
end $$;

-- p_enabled null clears the setting so the default applies again.
create or replace function ntf.fn_set_push_preference(p_unit uuid, p_category text, p_enabled boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then perform core.raise_error('UNAUTHENTICATED'); end if;
  if p_enabled is null then
    delete from ntf.channel_preferences
    where user_id = auth.uid() and channel = 'push' and business_unit_id is not distinct from p_unit and category is not distinct from p_category;
    return;
  end if;
  insert into ntf.channel_preferences (user_id, business_unit_id, category, channel, enabled)
  values (auth.uid(), p_unit, p_category, 'push', p_enabled)
  on conflict (user_id, business_unit_id, category, channel) do update set enabled = excluded.enabled;
end $$;

-- ---------------------------------------------------------------- grants
revoke execute on all functions in schema ntf from public;
grant execute on function ntf.fn_mark_read(uuid[]), ntf.fn_open(uuid), ntf.fn_save_push_subscription(text, text, text, text),
  ntf.fn_remove_push_subscription(uuid, text), ntf.fn_remove_push_endpoint(text), ntf.fn_save_preferences(time, time, boolean, boolean),
  ntf.fn_set_push_preference(uuid, text, boolean) to authenticated;
grant execute on function ntf.fn_route_event(uuid), ntf.fn_dispatch(uuid), ntf.fn_push_plan(uuid, uuid, text, text, timestamptz),
  ntf.fn_claim_deliveries(int), ntf.fn_delivery_result(uuid, text, text), ntf.fn_digest_candidates(timestamptz),
  ntf.fn_take_digest(uuid, timestamptz) to service_role;
grant execute on function ntf.in_quiet_hours(time, time, time), ntf.render(text, text, text, uuid, text) to authenticated, service_role;
