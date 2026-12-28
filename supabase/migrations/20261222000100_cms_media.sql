-- WEB-003, WEB-010, WEB-015: media library for the existing cms.pages and article CMS.
-- The old feat/web-cms entry model is intentionally not installed. This migration extends D-052.

create type cms.media_status as enum ('pending', 'ready', 'archived');

create table cms.media (
  id uuid primary key default core.uuid_v7(),
  kind text not null check (kind in ('image', 'video')),
  source text not null check (source in ('upload', 'youtube', 'tiktok', 'facebook')),
  status cms.media_status not null,
  title text not null check (char_length(btrim(title)) between 1 and 140),
  alt_text text check (char_length(btrim(alt_text)) between 1 and 300),
  caption text check (char_length(caption) <= 300),
  credit text check (char_length(credit) <= 120),
  storage_path text unique check (storage_path ~ '^library/[0-9a-f-]{36}\.(jpg|png|webp|avif|mp4|webm)$'),
  mime_type text,
  bytes bigint check (bytes > 0),
  external_id text check (external_id ~ '^[A-Za-z0-9_-]{1,64}$'),
  external_url text check (external_url ~ '^https://'),
  orientation text not null default 'landscape' check (orientation in ('landscape', 'portrait', 'square')),
  poster_id uuid references cms.media(id),
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((source = 'upload') = (storage_path is not null and mime_type is not null and bytes is not null)),
  check (kind = 'video' or source = 'upload'),
  check (kind <> 'image' or status = 'pending' or alt_text is not null),
  check (poster_id is distinct from id)
);
create trigger media_updated before update on cms.media for each row execute function core.tg_set_updated_at();
create unique index media_embed_uq on cms.media(source, external_id) where external_id is not null and status <> 'archived';
create index media_list_idx on cms.media(status, created_at desc);

create table cms.media_status_history (
  id uuid primary key default core.uuid_v7(),
  media_id uuid not null references cms.media(id),
  from_status cms.media_status,
  to_status cms.media_status not null,
  actor_id uuid references auth.users(id),
  created_at timestamptz not null default now()
);

create table cms.featured_videos (
  media_id uuid primary key references cms.media(id),
  position int not null default 0,
  featured_by uuid references auth.users(id),
  featured_at timestamptz not null default now()
);

alter table cms.media enable row level security;
alter table cms.media_status_history enable row level security;
alter table cms.featured_videos enable row level security;
revoke all on cms.media, cms.media_status_history from public, anon, authenticated;
grant select on cms.media, cms.media_status_history to authenticated;
grant all on cms.media, cms.media_status_history to service_role;
revoke all on cms.featured_videos from public, anon, authenticated;
grant select on cms.featured_videos to authenticated;
grant all on cms.featured_videos to service_role;
create policy media_editors on cms.media for select to authenticated using (cms.can_write());
create policy media_history_editors on cms.media_status_history for select to authenticated using (cms.can_write());
create policy featured_video_editors on cms.featured_videos for select to authenticated using (cms.can_write());

create or replace function cms.fn_media_embed(p_source text, p_external_id text, p_url text, p_title text, p_orientation text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  if not cms.can_write() then perform core.raise_error('FORBIDDEN'); end if;
  if p_source not in ('youtube', 'tiktok', 'facebook') or p_external_id !~ '^[A-Za-z0-9_-]{1,64}$'
     or p_url !~ '^https://' or p_orientation not in ('landscape', 'portrait', 'square')
     or char_length(btrim(coalesce(p_title, ''))) not between 1 and 140 then
    perform core.raise_error('VALIDATION_FAILED', 'Check the video link, title and shape.');
  end if;
  select id into v_id from cms.media where source = p_source and external_id = p_external_id and status <> 'archived';
  if v_id is not null then return v_id; end if;
  insert into cms.media(kind, source, status, title, external_id, external_url, orientation, created_by)
  values ('video', p_source, 'ready', btrim(p_title), p_external_id, p_url, p_orientation, auth.uid()) returning id into v_id;
  insert into cms.media_status_history(media_id, from_status, to_status, actor_id) values (v_id, null, 'ready', auth.uid());
  perform core.fn_emit_event('cms.media.ready', 'media', v_id, null, jsonb_build_object('source', p_source));
  return v_id;
end $$;

create or replace function cms.fn_media_upload(p_kind text, p_title text, p_mime text, p_bytes bigint, p_path text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  if not cms.can_write() then perform core.raise_error('FORBIDDEN'); end if;
  if char_length(btrim(coalesce(p_title, ''))) not between 1 and 140
     or p_path !~ '^library/[0-9a-f-]{36}\.(jpg|png|webp|avif|mp4|webm)$'
     or p_bytes is null or p_bytes <= 0
     or not ((p_kind = 'image' and p_mime in ('image/jpeg', 'image/png', 'image/webp', 'image/avif') and p_bytes <= 15728640)
          or (p_kind = 'video' and p_mime in ('video/mp4', 'video/webm') and p_bytes <= 209715200)) then
    perform core.raise_error('VALIDATION_FAILED', 'Use a supported image up to 15 MB or video up to 200 MB.');
  end if;
  insert into cms.media(kind, source, status, title, storage_path, mime_type, bytes, created_by)
  values (p_kind, 'upload', 'pending', btrim(p_title), p_path, p_mime, p_bytes, auth.uid()) returning id into v_id;
  insert into cms.media_status_history(media_id, from_status, to_status, actor_id) values (v_id, null, 'pending', auth.uid());
  return v_id;
end $$;

create or replace function cms.fn_media_ready(p_id uuid, p_alt text) returns cms.media_status
language plpgsql security definer set search_path = '' as $$
declare m cms.media;
begin
  if not cms.can_write() then perform core.raise_error('FORBIDDEN'); end if;
  select * into m from cms.media where id = p_id for update;
  if not found then perform core.raise_error('NOT_FOUND', 'File not found.'); end if;
  if m.status <> 'pending' then perform core.raise_error('INVALID_TRANSITION', 'This upload is already finished.'); end if;
  if m.kind = 'image' and char_length(btrim(coalesce(p_alt, ''))) not between 1 and 300 then
    perform core.raise_error('VALIDATION_FAILED', 'Describe the image for people who cannot see it.');
  end if;
  update cms.media set status = 'ready', alt_text = nullif(btrim(p_alt), '') where id = p_id;
  insert into cms.media_status_history(media_id, from_status, to_status, actor_id) values (p_id, 'pending', 'ready', auth.uid());
  perform core.fn_emit_event('cms.media.ready', 'media', p_id, null, jsonb_build_object('source', 'upload'));
  return 'ready';
end $$;

create or replace function cms.fn_media_update(p_id uuid, p_title text, p_alt text, p_caption text, p_credit text, p_poster uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare m cms.media;
begin
  if not cms.can_write() then perform core.raise_error('FORBIDDEN'); end if;
  select * into m from cms.media where id = p_id for update;
  if not found then perform core.raise_error('NOT_FOUND', 'File not found.'); end if;
  if char_length(btrim(coalesce(p_title, ''))) not between 1 and 140
     or (m.kind = 'image' and m.status = 'ready' and char_length(btrim(coalesce(p_alt, ''))) not between 1 and 300)
     or (p_poster is not null and not exists (select 1 from cms.media where id = p_poster and kind = 'image' and status = 'ready')) then
    perform core.raise_error('VALIDATION_FAILED', 'Check the title, image description and poster.');
  end if;
  update cms.media set title = btrim(p_title), alt_text = nullif(btrim(p_alt), ''),
    caption = nullif(left(btrim(p_caption), 300), ''), credit = nullif(left(btrim(p_credit), 120), ''), poster_id = p_poster where id = p_id;
end $$;

create or replace function cms.fn_media_transition(p_id uuid, p_to cms.media_status) returns cms.media_status
language plpgsql security definer set search_path = '' as $$
declare m cms.media;
begin
  if not cms.can_write() then perform core.raise_error('FORBIDDEN'); end if;
  select * into m from cms.media where id = p_id for update;
  if not found then perform core.raise_error('NOT_FOUND', 'File not found.'); end if;
  if not ((m.status = 'ready' and p_to = 'archived') or (m.status = 'archived' and p_to = 'ready')
          or (m.status = 'pending' and p_to = 'archived')) then
    perform core.raise_error('INVALID_TRANSITION', 'That media status change is not allowed.');
  end if;
  if p_to = 'archived' and (
    exists (select 1 from cms.pages p where p.status = 'published'
      and (strpos(p.live::text, m.id::text) > 0 or (m.storage_path is not null and strpos(p.live::text, m.storage_path) > 0)))
    or exists (select 1 from cms.media v where v.poster_id = m.id and v.status = 'ready')
    or exists (select 1 from cms.featured_videos f where f.media_id = m.id)
  ) then perform core.raise_error('MEDIA_IN_USE', 'This is live on a page or used as a poster. Replace it and publish first.'); end if;
  update cms.media set status = p_to where id = p_id;
  insert into cms.media_status_history(media_id, from_status, to_status, actor_id) values (p_id, m.status, p_to, auth.uid());
  perform core.fn_emit_event('cms.media.' || p_to::text, 'media', p_id, null, jsonb_build_object('source', m.source));
  return p_to;
end $$;

create or replace function cms.fn_feature_video(p_id uuid, p_featured boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not cms.can_publish() then perform core.raise_error('FORBIDDEN', 'Only a publisher can feature videos.'); end if;
  if p_featured then
    if not exists (select 1 from cms.media where id = p_id and kind = 'video' and status = 'ready') then
      perform core.raise_error('VALIDATION_FAILED', 'Choose a ready video.');
    end if;
    insert into cms.featured_videos(media_id, position, featured_by)
    values (p_id, (select coalesce(max(position), 0) + 1 from cms.featured_videos), auth.uid())
    on conflict (media_id) do nothing;
  else
    delete from cms.featured_videos where media_id = p_id;
  end if;
  perform audit.fn_log('media.featured', 'media', p_id, null, jsonb_build_object('featured', p_featured));
end $$;

create or replace function cms.fn_featured_video_ids() returns setof uuid
language sql stable security definer set search_path = '' as $$
  select f.media_id from cms.featured_videos f join cms.media m on m.id = f.media_id
  where m.status = 'ready' and m.kind = 'video' order by f.position, f.featured_at limit 12
$$;

-- Public reads expose only safe columns of ready media. No draft metadata, creator, or history.
create or replace function cms.fn_public_media(p_id uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', m.id, 'kind', m.kind, 'source', m.source, 'title', m.title,
    'alt', m.alt_text, 'caption', m.caption, 'path', m.storage_path, 'mime', m.mime_type,
    'externalId', m.external_id, 'url', m.external_url, 'orientation', m.orientation,
    'posterPath', p.storage_path)
  from cms.media m left join cms.media p on p.id = m.poster_id and p.status = 'ready'
  where m.id = p_id and m.status = 'ready'
$$;

create or replace function cms.fn_public_media_path(p_path text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select cms.fn_public_media(id) from cms.media where storage_path = p_path and status = 'ready'
$$;

create or replace function cms.valid_page_blocks(p jsonb) returns boolean language sql immutable as $$
  select jsonb_typeof(p) = 'array' and jsonb_array_length(p) <= 40 and pg_column_size(p) <= 200000
    and not exists (select 1 from jsonb_array_elements(p) b where jsonb_typeof(b) <> 'object'
      or b ->> 'type' is null or b ->> 'type' not in
      ('hero', 'rich_text', 'media', 'video', 'card_grid', 'cta_band', 'faq', 'testimonials', 'stats', 'form_embed', 'event_list'))
$$;

revoke execute on function cms.fn_media_embed(text, text, text, text, text), cms.fn_media_upload(text, text, text, bigint, text),
  cms.fn_media_ready(uuid, text), cms.fn_media_update(uuid, text, text, text, text, uuid),
  cms.fn_media_transition(uuid, cms.media_status), cms.fn_public_media(uuid), cms.fn_public_media_path(text),
  cms.fn_feature_video(uuid, boolean), cms.fn_featured_video_ids() from public;
grant execute on function cms.fn_media_embed(text, text, text, text, text), cms.fn_media_upload(text, text, text, bigint, text),
  cms.fn_media_ready(uuid, text), cms.fn_media_update(uuid, text, text, text, text, uuid),
  cms.fn_media_transition(uuid, cms.media_status) to authenticated;
grant execute on function cms.fn_feature_video(uuid, boolean) to authenticated;
grant execute on function cms.fn_public_media(uuid) to anon, authenticated, service_role;
grant execute on function cms.fn_public_media_path(text) to anon, authenticated, service_role;
grant execute on function cms.fn_featured_video_ids() to anon, authenticated, service_role;

-- Existing public-media bucket also holds library images and clips. The project-wide Storage upload limit
-- must be at least 200 MB; the bucket limit is raised when the Supabase Storage schema is present.
do $$
begin
  if exists (select 1 from pg_namespace where nspname = 'storage') then
    update storage.buckets set file_size_limit = 209715200,
      allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp', 'image/avif', 'video/mp4', 'video/webm']
    where id = 'public-media';
  end if;
end $$;
