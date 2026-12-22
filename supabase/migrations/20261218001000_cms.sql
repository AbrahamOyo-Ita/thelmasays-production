-- CMS: page and settings entries, drafts, revisions, editorial states and the media library.
-- WEB-001..004, WEB-007, WEB-010, WEB-013..015. Decisions D-025..D-028.
-- Tables are read-only for app roles. Every write goes through a security definer function that checks
-- content.write or content.publish, and every status change writes history and a domain event.

create type cms.entry_status as enum ('draft', 'in_review', 'scheduled', 'published', 'archived');
create type cms.media_kind as enum ('image', 'video');
create type cms.media_source as enum ('upload', 'youtube', 'tiktok', 'facebook');
create type cms.media_status as enum ('pending', 'ready', 'archived');

-- ---------------------------------------------------------------- tables

create table cms.entries (
  id uuid primary key default core.uuid_v7(),
  key text not null unique check (key ~ '^[a-z0-9-]+$'),
  kind text not null check (kind in ('page', 'settings')),
  title text not null check (char_length(title) between 1 and 80),
  path text check (path ~ '^/[a-z0-9/-]*$'),
  position int not null default 0,
  status cms.entry_status not null default 'draft',
  draft jsonb check (draft is null or jsonb_typeof(draft) = 'object'),   -- null: the editor starts from the code default
  draft_seo jsonb not null default '{}' check (jsonb_typeof(draft_seo) = 'object'),
  draft_version int not null default 0 check (draft_version >= 0),
  draft_updated_at timestamptz,
  draft_updated_by uuid references auth.users (id),
  published_revision_id uuid,
  scheduled_for timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((status = 'scheduled') = (scheduled_for is not null)),
  check ((kind = 'page') = (path is not null))
);
create trigger entries_updated before update on cms.entries for each row execute function core.tg_set_updated_at();
create index entries_scheduled_idx on cms.entries (scheduled_for) where status = 'scheduled';

-- WEB-004: append-only, numbered per entry.
create table cms.revisions (
  id uuid primary key default core.uuid_v7(),
  entry_id uuid not null references cms.entries (id),
  number int not null check (number > 0),
  document jsonb not null check (jsonb_typeof(document) = 'object'),
  seo jsonb not null default '{}',
  source_version int not null,
  published_by uuid references auth.users (id),
  published_at timestamptz not null default now(),
  unique (entry_id, number)
);
alter table cms.entries add constraint entries_published_revision_fk foreign key (published_revision_id) references cms.revisions (id);

create or replace function cms.tg_revisions_append_only() returns trigger
language plpgsql set search_path = '' as $$
begin
  raise exception using message = 'REVISIONS_APPEND_ONLY', errcode = '42501';
end $$;
create trigger revisions_append_only before update or delete on cms.revisions for each row execute function cms.tg_revisions_append_only();
create trigger revisions_no_truncate before truncate on cms.revisions for each statement execute function cms.tg_revisions_append_only();

create table cms.entry_status_history (
  id uuid primary key default core.uuid_v7(),
  entry_id uuid not null references cms.entries (id),
  from_status cms.entry_status,
  to_status cms.entry_status not null,
  reason text check (char_length(reason) <= 500),
  actor_id uuid,
  created_at timestamptz not null default now()
);
create index entry_history_idx on cms.entry_status_history (entry_id, created_at);

-- Allowed moves and the permission each needs. Scheduler moves run as service_role (no auth.uid()).
create table cms.entry_transitions (
  from_status cms.entry_status not null,
  to_status cms.entry_status not null,
  permission text not null references core.permissions (key),
  primary key (from_status, to_status)
);
insert into cms.entry_transitions values
  ('draft', 'in_review', 'content.write'),
  ('in_review', 'draft', 'content.write'),
  ('draft', 'published', 'content.publish'),
  ('in_review', 'published', 'content.publish'),
  ('draft', 'scheduled', 'content.publish'),
  ('in_review', 'scheduled', 'content.publish'),
  ('scheduled', 'draft', 'content.publish'),
  ('scheduled', 'published', 'content.publish'),
  ('published', 'archived', 'content.publish'),
  ('draft', 'archived', 'content.publish'),
  ('archived', 'draft', 'content.write');

-- WEB-010 / WEB-015: one row per image, uploaded video or embedded video.
create table cms.media (
  id uuid primary key default core.uuid_v7(),
  kind cms.media_kind not null,
  source cms.media_source not null,
  status cms.media_status not null default 'pending',
  title text not null check (char_length(title) between 1 and 140),
  alt_text text check (char_length(alt_text) between 1 and 300),
  caption text check (char_length(caption) <= 300),
  credit text check (char_length(credit) <= 120),
  storage_path text unique check (storage_path ~ '^[a-z0-9/._-]+$'),
  mime_type text,
  bytes bigint check (bytes > 0),
  width int check (width > 0),
  height int check (height > 0),
  external_id text check (external_id ~ '^[A-Za-z0-9_-]{1,64}$'),
  external_url text check (external_url ~ '^https://'),
  orientation text not null default 'landscape' check (orientation in ('landscape', 'portrait', 'square')),
  poster_id uuid references cms.media (id),
  created_by uuid references auth.users (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (kind = 'video' or source = 'upload'),
  check ((source = 'upload') = (storage_path is not null and mime_type is not null and bytes is not null)),
  check ((source <> 'upload') = (external_id is not null and external_url is not null)),
  check (kind <> 'image' or status = 'pending' or alt_text is not null),
  check (poster_id is distinct from id)
);
create trigger media_updated before update on cms.media for each row execute function core.tg_set_updated_at();
create unique index media_embed_uq on cms.media (source, external_id) where external_id is not null and status <> 'archived';
create index media_listing_idx on cms.media (status, created_at desc);

create table cms.media_status_history (
  id uuid primary key default core.uuid_v7(),
  media_id uuid not null references cms.media (id),
  from_status cms.media_status,
  to_status cms.media_status not null,
  actor_id uuid,
  created_at timestamptz not null default now()
);
create index media_history_idx on cms.media_status_history (media_id, created_at);

-- ---------------------------------------------------------------- RLS (staff with content.write read; nobody writes directly)

alter table cms.entries enable row level security;
alter table cms.revisions enable row level security;
alter table cms.entry_status_history enable row level security;
alter table cms.entry_transitions enable row level security;
alter table cms.media enable row level security;
alter table cms.media_status_history enable row level security;

revoke all on cms.entries, cms.revisions, cms.entry_status_history, cms.entry_transitions, cms.media, cms.media_status_history
  from public, anon, authenticated;
grant select on cms.entries, cms.revisions, cms.entry_status_history, cms.entry_transitions, cms.media, cms.media_status_history
  to authenticated, service_role;

create policy entries_read on cms.entries for select to authenticated using (core.auth_has_permission('content.write'));
create policy revisions_read on cms.revisions for select to authenticated using (core.auth_has_permission('content.write'));
create policy entry_history_read on cms.entry_status_history for select to authenticated using (core.auth_has_permission('content.write'));
create policy transitions_read on cms.entry_transitions for select to authenticated using (core.auth_has_permission('content.write'));
create policy media_read on cms.media for select to authenticated using (core.auth_has_permission('content.write'));
create policy media_history_read on cms.media_status_history for select to authenticated using (core.auth_has_permission('content.write'));

-- ---------------------------------------------------------------- entry functions

-- Internal: move an entry, write history and the event. Callers hold the row lock and have checked permission.
create or replace function cms._move_entry(e cms.entries, p_to cms.entry_status, p_reason text default null, p_scheduled_for timestamptz default null)
returns void
language plpgsql security definer set search_path = '' as $$
begin
  if e.status = p_to then return; end if;
  update cms.entries set status = p_to, scheduled_for = case when p_to = 'scheduled' then p_scheduled_for end where id = e.id;
  insert into cms.entry_status_history (entry_id, from_status, to_status, reason, actor_id)
  values (e.id, e.status, p_to, nullif(left(trim(p_reason), 500), ''), auth.uid());
  perform core.fn_emit_event(
    case p_to when 'in_review' then 'content.submitted' when 'published' then 'content.published' when 'scheduled' then 'content.scheduled'
              when 'archived' then 'content.archived' else 'content.status_changed' end,
    'content_entry', e.id, null, jsonb_build_object('key', e.key, 'from', e.status, 'to', p_to));
end $$;
revoke execute on function cms._move_entry(cms.entries, cms.entry_status, text, timestamptz) from public;

-- WEB-002: save the working draft. p_expected_version guards against overwriting someone else's save.
create or replace function cms.fn_save_draft(p_entry uuid, p_document jsonb, p_seo jsonb, p_expected_version int) returns int
language plpgsql security definer set search_path = '' as $$
declare
  e cms.entries;
begin
  perform core.require_permission('content.write');
  select * into e from cms.entries where id = p_entry for update;
  if e.id is null then perform core.raise_error('NOT_FOUND', 'That page was not found.'); end if;
  if e.draft_version <> p_expected_version then
    perform core.raise_error('EDIT_CONFLICT', 'Someone saved this page after you opened it. Reload to see their changes.');
  end if;
  if p_document is null or jsonb_typeof(p_document) <> 'object' or octet_length(p_document::text) > 512000 then
    perform core.raise_error('VALIDATION_FAILED', 'The page content is not valid.');
  end if;
  update cms.entries
  set draft = p_document, draft_seo = coalesce(p_seo, '{}'), draft_version = e.draft_version + 1,
      draft_updated_at = now(), draft_updated_by = auth.uid()
  where id = e.id;
  -- Editing a live, scheduled or archived page starts a new draft. Review keeps its state so fixes can be made in review.
  if e.status in ('published', 'scheduled', 'archived') then
    perform cms._move_entry(e, 'draft', 'Edited');
  end if;
  return e.draft_version + 1;
end $$;

-- WEB-002: every status change. Publishing stores a revision (WEB-004).
create or replace function cms.fn_entry_transition(p_entry uuid, p_to cms.entry_status, p_scheduled_for timestamptz default null, p_reason text default null)
returns cms.entry_status
language plpgsql security definer set search_path = '' as $$
declare
  e cms.entries;
  t cms.entry_transitions;
  v_rev uuid;
  v_number int;
begin
  select * into e from cms.entries where id = p_entry for update;
  if e.id is null then perform core.raise_error('NOT_FOUND', 'That page was not found.'); end if;
  select * into t from cms.entry_transitions where from_status = e.status and to_status = p_to;
  if t.from_status is null then
    -- Check permission before revealing anything about state.
    perform core.require_permission('content.write');
    perform core.raise_error('INVALID_TRANSITION', format('This page cannot move from %s to %s.', replace(e.status::text, '_', ' '), replace(p_to::text, '_', ' ')));
  end if;
  perform core.require_permission(t.permission);

  if p_to = 'scheduled' and (p_scheduled_for is null or p_scheduled_for < now() + interval '1 minute') then
    perform core.raise_error('VALIDATION_FAILED', 'Pick a publish time in the future.');
  end if;

  if p_to = 'published' then
    if e.draft is null then
      perform core.raise_error('VALIDATION_FAILED', 'Save a draft before publishing.');
    end if;
    select coalesce(max(number), 0) + 1 into v_number from cms.revisions where entry_id = e.id;
    insert into cms.revisions (entry_id, number, document, seo, source_version, published_by)
    values (e.id, v_number, e.draft, e.draft_seo, e.draft_version, auth.uid())
    returning id into v_rev;
    update cms.entries set published_revision_id = v_rev where id = e.id;
    perform audit.fn_log('content.published', 'content_entry', e.id, null, jsonb_build_object('key', e.key, 'revision', v_number));
  elsif p_to = 'archived' then
    perform audit.fn_log('content.archived', 'content_entry', e.id, null, jsonb_build_object('key', e.key));
  end if;

  perform cms._move_entry(e, p_to, p_reason, p_scheduled_for);
  return p_to;
end $$;

-- WEB-004: restore a revision into the draft. Does not publish.
create or replace function cms.fn_restore_revision(p_entry uuid, p_revision uuid, p_expected_version int) returns int
language plpgsql security definer set search_path = '' as $$
declare
  r cms.revisions;
  v_version int;
begin
  perform core.require_permission('content.write');
  select * into r from cms.revisions where id = p_revision and entry_id = p_entry;
  if r.id is null then perform core.raise_error('NOT_FOUND', 'That version was not found.'); end if;
  v_version := cms.fn_save_draft(p_entry, r.document, r.seo, p_expected_version);
  perform audit.fn_log('content.revision_restored', 'content_entry', p_entry, null, jsonb_build_object('revision', r.number));
  return v_version;
end $$;

-- Scheduler (cron, service role): publish every entry whose time has come.
create or replace function cms.fn_publish_due() returns setof text
language plpgsql security definer set search_path = '' as $$
declare
  e cms.entries;
begin
  for e in select * from cms.entries where status = 'scheduled' and scheduled_for <= now() order by scheduled_for for update skip locked loop
    perform cms.fn_entry_transition(e.id, 'published', null, 'Scheduled publish');
    return next e.key;
  end loop;
end $$;

-- Public read (WEB-014): the live document for a key, or nothing.
create or replace function cms.fn_published(p_key text)
returns table (document jsonb, seo jsonb, revision int, published_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select r.document, r.seo, r.number, r.published_at
  from cms.entries e
  join cms.revisions r on r.id = e.published_revision_id
  where e.key = p_key and e.status <> 'archived'
$$;

-- ---------------------------------------------------------------- media functions

create or replace function cms._move_media(m cms.media, p_to cms.media_status) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update cms.media set status = p_to where id = m.id;
  insert into cms.media_status_history (media_id, from_status, to_status, actor_id) values (m.id, m.status, p_to, auth.uid());
  perform core.fn_emit_event('media.' || p_to::text, 'media', m.id, null, jsonb_build_object('kind', m.kind, 'source', m.source));
end $$;
revoke execute on function cms._move_media(cms.media, cms.media_status) from public;

-- Upload limits live here as well as in the app, so a direct call cannot bypass them.
create or replace function cms.fn_create_upload(p_kind cms.media_kind, p_title text, p_mime text, p_bytes bigint, p_storage_path text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
begin
  perform core.require_permission('content.write');
  if p_kind = 'image' and (p_mime not in ('image/jpeg', 'image/png', 'image/webp', 'image/avif') or p_bytes > 15 * 1024 * 1024) then
    perform core.raise_error('VALIDATION_FAILED', 'Images must be JPEG, PNG, WebP or AVIF and 15 MB or smaller.');
  end if;
  if p_kind = 'video' and (p_mime not in ('video/mp4', 'video/webm') or p_bytes > 200 * 1024 * 1024) then
    perform core.raise_error('VALIDATION_FAILED', 'Videos must be MP4 or WebM and 200 MB or smaller.');
  end if;
  if nullif(trim(p_title), '') is null then perform core.raise_error('VALIDATION_FAILED', 'Add a title.'); end if;
  insert into cms.media (kind, source, status, title, storage_path, mime_type, bytes, created_by)
  values (p_kind, 'upload', 'pending', left(trim(p_title), 140), p_storage_path, p_mime, p_bytes, auth.uid())
  returning id into v_id;
  insert into cms.media_status_history (media_id, from_status, to_status, actor_id) values (v_id, null, 'pending', auth.uid());
  return v_id;
end $$;

-- The app confirms the object exists in storage before calling this.
create or replace function cms.fn_finish_upload(p_media uuid, p_width int, p_height int, p_alt text) returns cms.media_status
language plpgsql security definer set search_path = '' as $$
declare
  m cms.media;
begin
  perform core.require_permission('content.write');
  select * into m from cms.media where id = p_media for update;
  if m.id is null then perform core.raise_error('NOT_FOUND', 'That file was not found.'); end if;
  if m.status <> 'pending' then perform core.raise_error('INVALID_TRANSITION', 'This upload is already finished.'); end if;
  if m.kind = 'image' and nullif(trim(p_alt), '') is null then
    perform core.raise_error('VALIDATION_FAILED', 'Describe the image for people who cannot see it (alt text).');
  end if;
  update cms.media set width = p_width, height = p_height, alt_text = coalesce(nullif(left(trim(p_alt), 300), ''), alt_text),
    orientation = case when p_width is null or p_height is null then orientation
                       when p_height > p_width * 1.1 then 'portrait' when p_width > p_height * 1.1 then 'landscape' else 'square' end
  where id = m.id;
  perform cms._move_media(m, 'ready');
  return 'ready';
end $$;

create or replace function cms.fn_create_embed(p_source cms.media_source, p_external_id text, p_external_url text, p_title text, p_orientation text)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
begin
  perform core.require_permission('content.write');
  if p_source = 'upload' then perform core.raise_error('VALIDATION_FAILED', 'Use an upload for files.'); end if;
  if nullif(trim(p_title), '') is null then perform core.raise_error('VALIDATION_FAILED', 'Add a title.'); end if;
  select id into v_id from cms.media where source = p_source and external_id = p_external_id and status <> 'archived';
  if v_id is not null then return v_id; end if;  -- same video added twice: reuse it
  insert into cms.media (kind, source, status, title, external_id, external_url, orientation, created_by)
  values ('video', p_source, 'ready', left(trim(p_title), 140), p_external_id, p_external_url, coalesce(p_orientation, 'landscape'), auth.uid())
  returning id into v_id;
  insert into cms.media_status_history (media_id, from_status, to_status, actor_id) values (v_id, null, 'ready', auth.uid());
  perform core.fn_emit_event('media.ready', 'media', v_id, null, jsonb_build_object('kind', 'video', 'source', p_source));
  return v_id;
end $$;

create or replace function cms.fn_update_media(p_media uuid, p_title text, p_alt text, p_caption text, p_credit text, p_orientation text, p_poster uuid)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  m cms.media;
begin
  perform core.require_permission('content.write');
  select * into m from cms.media where id = p_media for update;
  if m.id is null then perform core.raise_error('NOT_FOUND', 'That file was not found.'); end if;
  if nullif(trim(p_title), '') is null then perform core.raise_error('VALIDATION_FAILED', 'Add a title.'); end if;
  if m.kind = 'image' and m.status <> 'pending' and nullif(trim(p_alt), '') is null then
    perform core.raise_error('VALIDATION_FAILED', 'Images need alt text.');
  end if;
  if p_poster is not null and not exists (select 1 from cms.media where id = p_poster and kind = 'image' and status = 'ready') then
    perform core.raise_error('VALIDATION_FAILED', 'Pick a ready image as the poster.');
  end if;
  update cms.media set title = left(trim(p_title), 140), alt_text = nullif(left(trim(p_alt), 300), ''),
    caption = nullif(left(trim(p_caption), 300), ''), credit = nullif(left(trim(p_credit), 120), ''),
    orientation = coalesce(p_orientation, orientation), poster_id = p_poster
  where id = m.id;
end $$;

-- ready <-> archived. Archiving is refused while a live page uses the item.
create or replace function cms.fn_media_transition(p_media uuid, p_to cms.media_status) returns cms.media_status
language plpgsql security definer set search_path = '' as $$
declare
  m cms.media;
  v_pages text;
begin
  perform core.require_permission('content.write');
  select * into m from cms.media where id = p_media for update;
  if m.id is null then perform core.raise_error('NOT_FOUND', 'That file was not found.'); end if;
  if not ((m.status = 'ready' and p_to = 'archived') or (m.status = 'archived' and p_to = 'ready') or (m.status = 'pending' and p_to = 'archived')) then
    perform core.raise_error('INVALID_TRANSITION', format('Media cannot move from %s to %s.', m.status, p_to));
  end if;
  if p_to = 'archived' then
    select string_agg(e.title, ', ' order by e.position) into v_pages
    from cms.entries e join cms.revisions r on r.id = e.published_revision_id
    where e.status <> 'archived' and strpos(r.document::text, m.id::text) > 0;
    if v_pages is not null then
      perform core.raise_error('MEDIA_IN_USE', 'This is live on: ' || v_pages || '. Replace it there and publish first.');
    end if;
  end if;
  perform cms._move_media(m, p_to);
  return p_to;
end $$;

-- Public render lookup: safe columns of ready media only.
create or replace function cms.fn_media_for_render(p_ids uuid[])
returns table (id uuid, kind cms.media_kind, source cms.media_source, title text, alt_text text, caption text, credit text,
               storage_path text, mime_type text, width int, height int, external_id text, external_url text, orientation text, poster_id uuid)
language sql stable security definer set search_path = '' as $$
  select m.id, m.kind, m.source, m.title, m.alt_text, m.caption, m.credit, m.storage_path, m.mime_type, m.width, m.height,
         m.external_id, m.external_url, m.orientation, m.poster_id
  from cms.media m
  where m.id = any (p_ids) and m.status = 'ready'
$$;

-- Names of staff who edited content, for "edited by" and history. Staff names only, and only for content editors.
create or replace function cms.fn_editor_names(p_ids uuid[]) returns table (id uuid, name text)
language sql stable security definer set search_path = '' as $$
  select p.id, coalesce(p.full_name, 'A teammate')
  from core.profiles p
  where p.id = any (p_ids)
    and core.auth_has_permission('content.write')
    and exists (select 1 from core.staff_memberships m where m.user_id = p.id)
$$;

revoke execute on all functions in schema cms from public;
grant execute on function cms.fn_save_draft(uuid, jsonb, jsonb, int), cms.fn_entry_transition(uuid, cms.entry_status, timestamptz, text),
  cms.fn_restore_revision(uuid, uuid, int), cms.fn_create_upload(cms.media_kind, text, text, bigint, text),
  cms.fn_finish_upload(uuid, int, int, text), cms.fn_create_embed(cms.media_source, text, text, text, text),
  cms.fn_update_media(uuid, text, text, text, text, text, uuid), cms.fn_media_transition(uuid, cms.media_status)
  to authenticated, service_role;
grant execute on function cms.fn_publish_due() to service_role;
grant execute on function cms.fn_editor_names(uuid[]) to authenticated, service_role;
grant execute on function cms.fn_published(text), cms.fn_media_for_render(uuid[]) to anon, authenticated, service_role;

-- ---------------------------------------------------------------- seed: one entry per public page, plus site settings

insert into cms.entries (key, kind, title, path, position) values
  ('home', 'page', 'Home', '/', 1),
  ('about', 'page', 'About', '/about', 2),
  ('work-with-thelma', 'page', 'Work with Thelma', '/work-with-thelma', 3),
  ('services', 'page', 'Services', '/services', 4),
  ('crystal-clean', 'page', 'Crystal Clean', '/services/crystal-clean', 5),
  ('contact', 'page', 'Get in touch', '/contact', 6),
  ('herhaven', 'page', 'HerHaven', '/herhaven', 7),
  ('jobs', 'page', 'Jobs', '/jobs', 8),
  ('insights', 'page', 'Insights', '/insights', 9),
  ('site', 'settings', 'Site settings', null, 10);

-- ---------------------------------------------------------------- storage bucket (Supabase only; the test cluster has no storage schema)

do $$
begin
  if exists (select 1 from pg_namespace where nspname = 'storage') then
    insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    values ('media', 'media', true, 209715200, array['image/jpeg', 'image/png', 'image/webp', 'image/avif', 'video/mp4', 'video/webm'])
    on conflict (id) do nothing;
  end if;
end $$;
