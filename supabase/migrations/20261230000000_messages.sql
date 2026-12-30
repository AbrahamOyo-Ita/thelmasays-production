-- D-078: website chat. Visitors message the business from the site; staff reply from the admin with text, photos,
-- documents and voice notes. A visitor is not signed in: a random token (only its SHA-256 is stored, like guest links)
-- in an httpOnly cookie or a private email link opens their conversation. Staff see conversations for the businesses
-- they hold messages.reply in; general questions (no business) go to staff with company-wide roles.

insert into core.permissions (key, description, sensitive) values ('messages.reply', 'Read and reply to website chats', false);
insert into core.role_permissions (role_id, permission_key)
select r.id, 'messages.reply' from core.roles r
where r.key in ('owner', 'general_manager', 'unit_manager', 'coach', 'recruitment_manager', 'recruiter', 'events_manager', 'trainer');

create type crm.conversation_status as enum ('open', 'closed');

-- Topics are the business unit slugs plus 'general'.
create table crm.conversations (
  id uuid primary key default core.uuid_v7(),
  reference text not null unique check (reference ~ '^MS-[2-9A-Z]{5}$'),
  business_unit_id uuid references core.business_units (id),
  topic text not null check (topic in ('general', 'speaking', 'compere', 'crystal-clean', 'coaching', 'productions', 'recruitment', 'training', 'herhaven', 'conference')),
  customer_id uuid not null references crm.customers (id),
  status crm.conversation_status not null default 'open',
  last_message_at timestamptz not null default now(),
  last_message_preview text not null default '' check (char_length(last_message_preview) <= 140),
  last_sender text not null default 'visitor' check (last_sender in ('visitor', 'staff', 'system')),
  staff_read_at timestamptz,
  visitor_read_at timestamptz,
  idempotency_key uuid unique,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index conversations_inbox_idx on crm.conversations (status, last_message_at desc);
create index conversations_customer_idx on crm.conversations (customer_id);
create trigger conversations_updated before update on crm.conversations for each row execute function core.tg_set_updated_at();

create table crm.conversation_status_history (
  id uuid primary key default core.uuid_v7(),
  conversation_id uuid not null references crm.conversations (id),
  from_status crm.conversation_status,
  to_status crm.conversation_status not null,
  actor_id uuid references auth.users (id),
  created_at timestamptz not null default now()
);
create index conversation_history_idx on crm.conversation_status_history (conversation_id, created_at);

create table crm.conversation_tokens (
  token_hash bytea primary key check (octet_length(token_hash) = 32),
  conversation_id uuid not null references crm.conversations (id),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '180 days'
);
create index conversation_tokens_conversation_idx on crm.conversation_tokens (conversation_id);

-- One attachment per message, like WhatsApp: a photo, a document or a voice note, with an optional caption.
create table crm.messages (
  id uuid primary key default core.uuid_v7(),
  conversation_id uuid not null references crm.conversations (id),
  sender text not null check (sender in ('visitor', 'staff', 'system')),
  sender_user_id uuid references auth.users (id),
  kind text not null check (kind in ('text', 'image', 'document', 'voice')),
  body text not null default '' check (char_length(body) <= 4000),
  file_path text unique check (file_path ~ '^chat/[0-9a-f-]{36}/[0-9a-f-]{36}\.(jpg|png|webp|pdf|docx|xlsx|pptx|webm|m4a|ogg)$'),
  file_type text check (file_type in ('image/jpeg', 'image/png', 'image/webp', 'application/pdf',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    'audio/webm', 'audio/mp4', 'audio/ogg')),
  file_name text check (char_length(file_name) between 1 and 120),
  file_bytes int check (file_bytes between 1 and 10485760),
  duration_seconds int check (duration_seconds between 1 and 600),
  client_key uuid unique,
  created_at timestamptz not null default now(),
  check ((kind = 'text') = (file_path is null)),
  check ((file_path is null) = (file_type is null) and (file_path is null) = (file_bytes is null)),
  check (kind <> 'text' or char_length(btrim(body)) >= 1),
  check (kind = 'voice' or duration_seconds is null),
  check (kind <> 'voice' or duration_seconds is not null),
  check (kind <> 'document' or file_name is not null),
  check ((sender = 'staff') = (sender_user_id is not null)),
  check (file_path is null or file_path like 'chat/' || conversation_id::text || '/%')
);
create index messages_thread_idx on crm.messages (conversation_id, created_at);

alter table crm.conversations enable row level security;
alter table crm.conversation_status_history enable row level security;
alter table crm.conversation_tokens enable row level security;
alter table crm.messages enable row level security;
revoke all on crm.conversations, crm.conversation_status_history, crm.conversation_tokens, crm.messages from public, anon, authenticated;
grant select on crm.conversations, crm.conversation_status_history, crm.messages to authenticated;
grant all on crm.conversations, crm.conversation_status_history, crm.conversation_tokens, crm.messages to service_role;

create policy conversations_staff_read on crm.conversations for select to authenticated
  using (core.auth_has_permission('messages.reply', business_unit_id));
create policy conversation_history_staff_read on crm.conversation_status_history for select to authenticated
  using (exists (select 1 from crm.conversations c where c.id = conversation_id and core.auth_has_permission('messages.reply', c.business_unit_id)));
create policy messages_staff_read on crm.messages for select to authenticated
  using (exists (select 1 from crm.conversations c where c.id = conversation_id and core.auth_has_permission('messages.reply', c.business_unit_id)));
-- conversation_tokens: no policies on purpose. Only the security definer functions below read them.

-- ---------------------------------------------------------------- helpers

create or replace function crm.message_preview(p_kind text, p_body text) returns text
language sql immutable set search_path = '' as $$
  select left(case
    when p_kind = 'image' then 'Photo' || coalesce(nullif(': ' || btrim(p_body), ': '), '')
    when p_kind = 'document' then 'Document' || coalesce(nullif(': ' || btrim(p_body), ': '), '')
    when p_kind = 'voice' then 'Voice note'
    else regexp_replace(btrim(p_body), '\s+', ' ', 'g') end, 140)
$$;

-- The only place a conversation's status changes. History and event in the same transaction (rule 4).
create or replace function crm.set_conversation_status(p_conversation uuid, p_to crm.conversation_status, p_actor uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  c crm.conversations;
begin
  select * into c from crm.conversations where id = p_conversation for update;
  if not found then perform core.raise_error('NOT_FOUND', 'Conversation not found.'); end if;
  if c.status = p_to then return; end if;
  update crm.conversations set status = p_to where id = c.id;
  insert into crm.conversation_status_history (conversation_id, from_status, to_status, actor_id) values (c.id, c.status, p_to, p_actor);
  perform core.fn_emit_event('chat.conversation.' || case when p_to = 'closed' then 'closed' else 'reopened' end, 'conversation', c.id, c.business_unit_id,
    jsonb_build_object('reference', c.reference));
end $$;
revoke execute on function crm.set_conversation_status(uuid, crm.conversation_status, uuid) from public, anon, authenticated;

create or replace function crm.conversation_by_token(p_hash bytea) returns crm.conversations
language sql stable security definer set search_path = '' as $$
  select c.* from crm.conversation_tokens t join crm.conversations c on c.id = t.conversation_id
  where t.token_hash = p_hash and t.expires_at > now()
$$;
revoke execute on function crm.conversation_by_token(bytea) from public, anon, authenticated;

-- Inserts one message and moves the conversation along. Returns the id; a repeated client key returns the first.
create or replace function crm.add_message(p_conversation uuid, p_sender text, p_user uuid, p_kind text, p_body text,
  p_file_path text, p_file_type text, p_file_name text, p_file_bytes int, p_duration int, p_client_key uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  c crm.conversations;
  v_id uuid;
  v_unread boolean;
begin
  if p_client_key is not null then
    perform pg_advisory_xact_lock(hashtextextended('msg:' || p_client_key::text, 0));
    select m.id into v_id from crm.messages m where m.client_key = p_client_key and m.conversation_id = p_conversation;
    if v_id is not null then return v_id; end if;
  end if;
  select * into c from crm.conversations where id = p_conversation for update;
  if not found then perform core.raise_error('NOT_FOUND', 'Conversation not found.'); end if;
  if p_kind not in ('text', 'image', 'document', 'voice') then perform core.raise_error('VALIDATION_FAILED', 'Send a message, a photo, a document or a voice note.'); end if;
  if p_kind = 'text' and char_length(btrim(coalesce(p_body, ''))) = 0 then perform core.raise_error('VALIDATION_FAILED', 'Type a message first.'); end if;
  if char_length(coalesce(p_body, '')) > 4000 then perform core.raise_error('VALIDATION_FAILED', 'Keep a message under 4,000 characters.'); end if;

  insert into crm.messages (conversation_id, sender, sender_user_id, kind, body, file_path, file_type, file_name, file_bytes, duration_seconds, client_key)
  values (c.id, p_sender, p_user, p_kind, btrim(coalesce(p_body, '')), p_file_path, p_file_type, nullif(btrim(coalesce(p_file_name, '')), ''), p_file_bytes, p_duration, p_client_key)
  returning id into v_id;

  -- Was the other side already behind? Then this message joins an unread burst and needs no new alert.
  v_unread := case
    when p_sender = 'visitor' then c.last_sender = 'visitor' and (c.staff_read_at is null or c.staff_read_at < c.last_message_at)
    when p_sender = 'staff' then c.last_sender = 'staff' and (c.visitor_read_at is null or c.visitor_read_at < c.last_message_at)
    else true end;

  update crm.conversations set
    last_message_at = now(), last_message_preview = crm.message_preview(p_kind, p_body), last_sender = p_sender,
    staff_read_at = case when p_sender = 'staff' then now() else staff_read_at end,
    visitor_read_at = case when p_sender = 'visitor' then now() else visitor_read_at end
  where id = c.id;

  if c.status = 'closed' and p_sender in ('visitor', 'staff') then perform crm.set_conversation_status(c.id, 'open', p_user); end if;

  if not v_unread and p_sender = 'visitor' then
    perform core.fn_emit_event('chat.message.received', 'conversation', c.id, c.business_unit_id, jsonb_build_object('reference', c.reference), 1, 'guest');
  elsif not v_unread and p_sender = 'staff' then
    perform core.fn_emit_event('chat.reply.sent', 'conversation', c.id, c.business_unit_id, jsonb_build_object('reference', c.reference, 'message_id', v_id));
  end if;
  return v_id;
end $$;
revoke execute on function crm.add_message(uuid, text, uuid, text, text, text, text, text, int, int, uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------- visitor API (by token)
-- Called by the server with the service role after it hashes the visitor's token, like enquiry intake. Visitors have
-- no access to the crm schema themselves.

create or replace function crm.fn_start_conversation(p_topic text, p_full_name text, p_email text, p_phone_e164 text, p_body text,
  p_token_hash bytea, p_idempotency_key uuid)
returns table (conversation_id uuid, reference text, created boolean)
language plpgsql security definer set search_path = '' as $$
declare
  v_unit uuid;
  v_customer uuid;
  v_id uuid;
  v_reference text;
  v_email text := nullif(lower(btrim(coalesce(p_email, ''))), '');
  v_phone text := nullif(btrim(coalesce(p_phone_e164, '')), '');
  v_name text := btrim(coalesce(p_full_name, ''));
  v_user uuid := auth.uid();
begin
  if p_idempotency_key is not null then
    perform pg_advisory_xact_lock(hashtextextended('idem:' || p_idempotency_key::text, 0));
    return query select c.id, c.reference, false from crm.conversations c where c.idempotency_key = p_idempotency_key;
    if found then return; end if;
  end if;
  if octet_length(p_token_hash) is distinct from 32 then perform core.raise_error('VALIDATION_FAILED', 'Start the chat again.'); end if;
  if char_length(v_name) not between 2 and 120 then perform core.raise_error('VALIDATION_FAILED', 'Enter your name.'); end if;
  if v_email is null and v_phone is null then perform core.raise_error('VALIDATION_FAILED', 'Add an email address or phone number, so we can reply if you leave.'); end if;
  if v_email is not null and v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then perform core.raise_error('VALIDATION_FAILED', 'Check the email address.'); end if;
  if v_phone is not null and v_phone !~ '^\+[1-9][0-9]{7,14}$' then perform core.raise_error('VALIDATION_FAILED', 'Check the phone number.'); end if;
  if char_length(btrim(coalesce(p_body, ''))) not between 1 and 4000 then perform core.raise_error('VALIDATION_FAILED', 'Tell us what you need.'); end if;
  if p_topic = 'general' then v_unit := null;
  else
    select u.id into v_unit from core.business_units u where u.slug = p_topic and u.status = 'active';
    if v_unit is null then perform core.raise_error('VALIDATION_FAILED', 'Choose what you need help with.'); end if;
  end if;

  -- Like enquiries: a signed-in customer is matched through their account; nobody else is matched automatically.
  if v_user is not null then
    select c.id into v_customer from crm.customers c where c.user_id = v_user and c.merged_into_id is null;
  end if;
  if v_customer is null then
    insert into crm.customers (user_id, full_name, email, phone_e164, created_by)
    values (v_user, v_name, v_email, v_phone, v_user) returning id into v_customer;
    insert into crm.duplicate_candidates (customer_id, possible_duplicate_id, reason)
    select v_customer, c.id, case when c.email = v_email then 'same_email' else 'same_phone' end
    from crm.customers c
    where c.id <> v_customer and c.merged_into_id is null and (c.email = v_email or c.phone_e164 = v_phone)
    on conflict do nothing;
  end if;

  for attempt in 1 .. 8 loop
    v_reference := 'MS-' || core.random_code(5);
    begin
      insert into crm.conversations (reference, business_unit_id, topic, customer_id, idempotency_key)
      values (v_reference, v_unit, p_topic, v_customer, p_idempotency_key) returning id into v_id;
      exit;
    exception when unique_violation then
      if attempt = 8 then raise; end if;
    end;
  end loop;
  insert into crm.conversation_tokens (token_hash, conversation_id) values (p_token_hash, v_id);
  insert into crm.conversation_status_history (conversation_id, from_status, to_status, actor_id) values (v_id, null, 'open', v_user);

  insert into crm.messages (conversation_id, sender, kind, body) values (v_id, 'visitor', 'text', btrim(p_body));
  insert into crm.messages (conversation_id, sender, kind, body) values (v_id, 'system', 'text',
    'Thank you, ' || split_part(v_name, ' ', 1) || '. Your message is with the team, and a person replies right here. '
    || case when v_email is not null then 'You can close this page: we email you when we reply.'
            else 'Keep this page, or come back to it from the same phone, to see the reply.' end);
  update crm.conversations set last_message_at = now(), last_message_preview = crm.message_preview('text', p_body), last_sender = 'visitor',
    visitor_read_at = now() where id = v_id;

  perform core.fn_emit_event('chat.conversation.started', 'conversation', v_id, v_unit, jsonb_build_object('reference', v_reference), 1, 'guest');
  return query select v_id, v_reference, true;
end $$;

-- The thread for the visitor. Messages after p_after only (for polling). Staff are shown by first name.
create or replace function crm.fn_guest_thread(p_hash bytea, p_after timestamptz default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  c crm.conversations;
begin
  c := crm.conversation_by_token(p_hash);
  if c.id is null then return null; end if;
  return jsonb_build_object(
    'reference', c.reference, 'status', c.status, 'topic', c.topic,
    'unit', coalesce((select u.name from core.business_units u where u.id = c.business_unit_id), 'ThelmaSays'),
    'name', (select split_part(cu.full_name, ' ', 1) from crm.customers cu where cu.id = c.customer_id),
    'staff_read_at', c.staff_read_at,
    'messages', coalesce((select jsonb_agg(jsonb_build_object(
        'id', m.id, 'sender', m.sender, 'kind', m.kind, 'body', m.body, 'file_type', m.file_type, 'file_name', m.file_name,
        'file_bytes', m.file_bytes, 'duration', m.duration_seconds, 'created_at', m.created_at,
        'author', case when m.sender = 'staff' then coalesce(nullif(split_part(coalesce(pr.full_name, ''), ' ', 1), ''), 'ThelmaSays') end
      ) order by m.created_at, m.id)
      from (select * from crm.messages where conversation_id = c.id and (p_after is null or created_at > p_after) order by created_at desc, id desc limit 300) m
      left join core.profiles pr on pr.id = m.sender_user_id), '[]'::jsonb));
end $$;

create or replace function crm.fn_guest_send_message(p_hash bytea, p_kind text, p_body text, p_file_path text, p_file_type text,
  p_file_name text, p_file_bytes int, p_duration int, p_client_key uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  c crm.conversations;
begin
  c := crm.conversation_by_token(p_hash);
  if c.id is null then perform core.raise_error('NOT_FOUND', 'This chat link is not valid any more. Start a new chat from the contact page.'); end if;
  return crm.add_message(c.id, 'visitor', null, p_kind, p_body, p_file_path, p_file_type, p_file_name, p_file_bytes, p_duration, p_client_key);
end $$;

create or replace function crm.fn_guest_mark_read(p_hash bytea) returns void
language plpgsql security definer set search_path = '' as $$
declare
  c crm.conversations;
begin
  c := crm.conversation_by_token(p_hash);
  if c.id is not null then update crm.conversations set visitor_read_at = now() where id = c.id; end if;
end $$;

-- The conversation id a visitor's token opens, for the file route (it checks the file belongs to it).
create or replace function crm.fn_guest_conversation_id(p_hash bytea) returns uuid
language sql stable security definer set search_path = '' as $$ select (crm.conversation_by_token(p_hash)).id $$;

revoke execute on function crm.fn_start_conversation(text, text, text, text, text, bytea, uuid), crm.fn_guest_thread(bytea, timestamptz),
  crm.fn_guest_send_message(bytea, text, text, text, text, text, int, int, uuid), crm.fn_guest_mark_read(bytea), crm.fn_guest_conversation_id(bytea)
  from public, anon, authenticated;
grant execute on function crm.fn_start_conversation(text, text, text, text, text, bytea, uuid), crm.fn_guest_thread(bytea, timestamptz),
  crm.fn_guest_send_message(bytea, text, text, text, text, text, int, int, uuid), crm.fn_guest_mark_read(bytea), crm.fn_guest_conversation_id(bytea)
  to service_role;

-- A new private link for an email (service role only).
create or replace function crm.fn_issue_conversation_token(p_conversation uuid, p_hash bytea) returns void
language sql security definer set search_path = '' as $$
  insert into crm.conversation_tokens (token_hash, conversation_id) values (p_hash, p_conversation)
$$;
revoke execute on function crm.fn_issue_conversation_token(uuid, bytea) from public, anon, authenticated;
grant execute on function crm.fn_issue_conversation_token(uuid, bytea) to service_role;

-- ---------------------------------------------------------------- staff API

create or replace function crm.require_conversation(p_conversation uuid) returns crm.conversations
language plpgsql stable security definer set search_path = '' as $$
declare
  c crm.conversations;
begin
  select * into c from crm.conversations where id = p_conversation;
  if not found then perform core.raise_error('NOT_FOUND', 'Conversation not found.'); end if;
  perform core.require_permission('messages.reply', c.business_unit_id);
  return c;
end $$;
revoke execute on function crm.require_conversation(uuid) from public, anon;
-- The app calls it before storing a staff attachment, so a file is never saved for a chat the person may not answer.
grant execute on function crm.require_conversation(uuid) to authenticated, service_role;

create or replace function crm.fn_staff_conversations(p_status text default 'open', p_limit int default 200)
returns table (id uuid, reference text, topic text, unit text, status text, name text, email text, phone text,
  last_message_at timestamptz, last_message_preview text, last_sender text, unread boolean)
language sql stable security definer set search_path = '' as $$
  select c.id, c.reference, c.topic, coalesce(u.name, 'General'), c.status::text, cu.full_name, cu.email, cu.phone_e164,
    c.last_message_at, c.last_message_preview, c.last_sender,
    c.last_sender = 'visitor' and (c.staff_read_at is null or c.staff_read_at < c.last_message_at)
  from crm.conversations c
  join crm.customers cu on cu.id = c.customer_id
  left join core.business_units u on u.id = c.business_unit_id
  where core.auth_has_permission('messages.reply', c.business_unit_id)
    and (p_status = 'all' or c.status::text = p_status)
  order by c.last_message_at desc
  limit least(greatest(p_limit, 1), 500)
$$;

create or replace function crm.fn_staff_unread_count() returns int
language sql stable security definer set search_path = '' as $$
  select count(*)::int from crm.conversations c
  where c.last_sender = 'visitor' and (c.staff_read_at is null or c.staff_read_at < c.last_message_at)
    and core.auth_has_permission('messages.reply', c.business_unit_id)
$$;

create or replace function crm.fn_staff_thread(p_conversation uuid, p_after timestamptz default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  c crm.conversations;
begin
  c := crm.require_conversation(p_conversation);
  return jsonb_build_object(
    'id', c.id, 'reference', c.reference, 'status', c.status, 'topic', c.topic, 'customer_id', c.customer_id,
    'unit', coalesce((select u.name from core.business_units u where u.id = c.business_unit_id), 'General'),
    'visitor_read_at', c.visitor_read_at, 'created_at', c.created_at,
    'contact', (select jsonb_build_object('name', cu.full_name, 'email', cu.email, 'phone', cu.phone_e164) from crm.customers cu where cu.id = c.customer_id),
    'messages', coalesce((select jsonb_agg(jsonb_build_object(
        'id', m.id, 'sender', m.sender, 'kind', m.kind, 'body', m.body, 'file_type', m.file_type, 'file_name', m.file_name,
        'file_bytes', m.file_bytes, 'duration', m.duration_seconds, 'created_at', m.created_at,
        'author', case when m.sender = 'staff' then coalesce(nullif(pr.full_name, ''), 'Staff') end
      ) order by m.created_at, m.id)
      from (select * from crm.messages where conversation_id = c.id and (p_after is null or created_at > p_after) order by created_at desc, id desc limit 500) m
      left join core.profiles pr on pr.id = m.sender_user_id), '[]'::jsonb));
end $$;

create or replace function crm.fn_staff_send_message(p_conversation uuid, p_kind text, p_body text, p_file_path text, p_file_type text,
  p_file_name text, p_file_bytes int, p_duration int, p_client_key uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  c crm.conversations;
begin
  c := crm.require_conversation(p_conversation);
  return crm.add_message(c.id, 'staff', auth.uid(), p_kind, p_body, p_file_path, p_file_type, p_file_name, p_file_bytes, p_duration, p_client_key);
end $$;

create or replace function crm.fn_staff_mark_read(p_conversation uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  c crm.conversations;
begin
  c := crm.require_conversation(p_conversation);
  update crm.conversations set staff_read_at = now() where id = c.id;
end $$;

create or replace function crm.fn_conversation_transition(p_conversation uuid, p_to crm.conversation_status) returns void
language plpgsql security definer set search_path = '' as $$
declare
  c crm.conversations;
begin
  c := crm.require_conversation(p_conversation);
  perform crm.set_conversation_status(c.id, p_to, auth.uid());
end $$;

revoke execute on function crm.fn_staff_conversations(text, int), crm.fn_staff_unread_count(), crm.fn_staff_thread(uuid, timestamptz),
  crm.fn_staff_send_message(uuid, text, text, text, text, text, int, int, uuid), crm.fn_staff_mark_read(uuid),
  crm.fn_conversation_transition(uuid, crm.conversation_status) from public, anon;
grant execute on function crm.fn_staff_conversations(text, int), crm.fn_staff_unread_count(), crm.fn_staff_thread(uuid, timestamptz),
  crm.fn_staff_send_message(uuid, text, text, text, text, text, int, int, uuid), crm.fn_staff_mark_read(uuid),
  crm.fn_conversation_transition(uuid, crm.conversation_status) to authenticated, service_role;

-- ---------------------------------------------------------------- alerts
-- One push per burst: a second message before staff open the chat does not alert again (crm.add_message).
insert into ntf.rules (event_type, category, priority, audience, permission_key, title, body, deep_link) values
  ('chat.conversation.started', 'messages', 'high', 'permission', 'messages.reply', 'New chat. {unit}.', 'Chat {reference}. Tap to reply.', '/admin/messages/{id}'),
  ('chat.message.received', 'messages', 'high', 'permission', 'messages.reply', 'New message. {unit}.', 'Chat {reference}. Tap to reply.', '/admin/messages/{id}');
