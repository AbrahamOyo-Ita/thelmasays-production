-- WEB-001 (D-052): pages built from typed blocks. Editors draft; a publisher publishes a snapshot, so later edits never
-- reach the live page until published again. Block shapes are checked by the app on save and again on render; the
-- database checks the envelope: a list of at most 40 known block types, under 200 KB.

create type cms.page_status as enum ('draft', 'published', 'archived');

create or replace function cms.valid_page_blocks(p jsonb) returns boolean language sql immutable as $$
  select jsonb_typeof(p) = 'array' and jsonb_array_length(p) <= 40 and pg_column_size(p) <= 200000
    and not exists (
      select 1 from jsonb_array_elements(p) b
      where jsonb_typeof(b) <> 'object'
        or b ->> 'type' is null
        or b ->> 'type' not in ('hero', 'rich_text', 'media', 'card_grid', 'cta_band', 'faq', 'testimonials', 'stats', 'form_embed', 'event_list'))
$$;

-- Top-level paths the site already uses. A page can never shadow them.
create or replace function cms.reserved_slug(p text) returns boolean language sql immutable as $$
  select p = any (array['about', 'account', 'admin', 'api', 'auth', 'coaching', 'contact', 'design', 'events', 'herhaven', 'insights', 'jobs',
    'newsletter', 'pay', 'policies', 'press', 'productions', 'r', 's', 't', 'services', 'sign-in', 'speaking', 'verify', 'work-with-thelma',
    'robots.txt', 'sitemap.xml', 'manifest.webmanifest', 'opengraph-image', 'twitter-image', 'portal', 'calendar', 'engagements'])
$$;

create table cms.pages (
  id uuid primary key default core.uuid_v7(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) between 3 and 60 and not cms.reserved_slug(slug)),
  title text not null check (char_length(btrim(title)) between 3 and 120),
  seo_title text not null default '' check (char_length(seo_title) <= 70),
  seo_description text not null default '' check (char_length(seo_description) <= 160),
  blocks jsonb not null default '[]' check (cms.valid_page_blocks(blocks)),
  status cms.page_status not null default 'draft',
  live jsonb,
  live_version int not null default 0,
  published_at timestamptz,
  updated_by uuid references auth.users (id),
  created_by uuid references auth.users (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger pages_updated before update on cms.pages for each row execute function core.tg_set_updated_at();

create table cms.page_status_history (
  id uuid primary key default core.uuid_v7(),
  page_id uuid not null references cms.pages (id),
  from_status cms.page_status,
  to_status cms.page_status not null,
  actor_id uuid references auth.users (id),
  created_at timestamptz not null default now()
);

create table cms.page_versions (
  page_id uuid not null references cms.pages (id),
  version int not null,
  snapshot jsonb not null,
  published_by uuid references auth.users (id),
  published_at timestamptz not null default now(),
  primary key (page_id, version)
);

create or replace function cms.fn_save_page(p_id uuid, p_slug text, p_title text, p_seo_title text, p_seo_description text, p_blocks jsonb)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
  v_status cms.page_status;
begin
  if not cms.can_write() then perform core.raise_error('FORBIDDEN'); end if;
  if cms.reserved_slug(p_slug) then perform core.raise_error('VALIDATION_FAILED', 'That address is already used by the site. Choose another.'); end if;
  if not cms.valid_page_blocks(coalesce(p_blocks, '[]')) then perform core.raise_error('VALIDATION_FAILED', 'The page has an unknown block or too many blocks.'); end if;
  if exists (select 1 from cms.pages where slug = p_slug and id is distinct from p_id) then
    perform core.raise_error('VALIDATION_FAILED', 'Another page uses that address.');
  end if;
  if p_id is null then
    insert into cms.pages (slug, title, seo_title, seo_description, blocks, created_by, updated_by)
    values (p_slug, btrim(p_title), btrim(p_seo_title), btrim(p_seo_description), p_blocks, auth.uid(), auth.uid()) returning id into v_id;
    insert into cms.page_status_history (page_id, from_status, to_status, actor_id) values (v_id, null, 'draft', auth.uid());
    perform audit.fn_log('page.created', 'page', v_id, null, '{}');
    return v_id;
  end if;
  select status into v_status from cms.pages where id = p_id for update;
  if not found then perform core.raise_error('NOT_FOUND', 'Page not found.'); end if;
  -- A live page keeps its address: links and search results point at it. Unpublish first to move it.
  if v_status = 'published' and exists (select 1 from cms.pages where id = p_id and slug <> p_slug) then
    perform core.raise_error('VALIDATION_FAILED', 'Unpublish the page before changing its address.');
  end if;
  update cms.pages set slug = p_slug, title = btrim(p_title), seo_title = btrim(p_seo_title), seo_description = btrim(p_seo_description),
    blocks = p_blocks, updated_by = auth.uid() where id = p_id;
  perform audit.fn_log('page.saved', 'page', p_id, null, '{}');
  return p_id;
end $$;

-- draft -> published, published -> published (publish the latest changes), published -> draft (unpublish),
-- published or draft -> archived, archived -> draft. Publisher only.
create or replace function cms.fn_page_transition(p_id uuid, p_to cms.page_status) returns int
language plpgsql security definer set search_path = '' as $$
declare
  p cms.pages;
  v_from cms.page_status;
begin
  if not cms.can_publish() then perform core.raise_error('FORBIDDEN', 'Only a publisher can do that.'); end if;
  select * into p from cms.pages where id = p_id for update;
  if not found then perform core.raise_error('NOT_FOUND', 'Page not found.'); end if;
  v_from := p.status;
  if (p.status, p_to) not in (('draft', 'published'), ('published', 'published'), ('published', 'draft'), ('published', 'archived'), ('draft', 'archived'), ('archived', 'draft')) then
    perform core.raise_error('INVALID_TRANSITION', format('A page cannot go from %s to %s.', p.status, p_to));
  end if;
  if p_to = 'published' then
    if jsonb_array_length(p.blocks) = 0 then perform core.raise_error('VALIDATION_FAILED', 'Add at least one block before publishing.'); end if;
    update cms.pages set status = 'published', live_version = live_version + 1, published_at = now(),
      live = jsonb_build_object('title', title, 'seo_title', seo_title, 'seo_description', seo_description, 'blocks', blocks)
    where id = p_id returning * into p;
    insert into cms.page_versions (page_id, version, snapshot, published_by) values (p_id, p.live_version, p.live, auth.uid());
  else
    update cms.pages set status = p_to, live = null where id = p_id returning * into p;
  end if;
  insert into cms.page_status_history (page_id, from_status, to_status, actor_id) values (p_id, v_from, p_to, auth.uid());
  perform audit.fn_log('page.' || p_to::text, 'page', p_id, null, jsonb_build_object('from', v_from, 'version', p.live_version));
  perform core.fn_emit_event('cms.page.' || p_to::text, 'page', p_id, null, jsonb_build_object('slug', p.slug));
  return p.live_version;
end $$;

create or replace function cms.fn_public_page(p_slug text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select live || jsonb_build_object('slug', slug, 'published_at', published_at, 'updated_at', updated_at)
  from cms.pages where slug = p_slug and status = 'published'
$$;

create or replace function cms.fn_public_page_slugs() returns table (slug text, published_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select slug, published_at from cms.pages where status = 'published' order by slug limit 500
$$;

alter table cms.pages enable row level security;
alter table cms.page_status_history enable row level security;
alter table cms.page_versions enable row level security;
revoke all on cms.pages, cms.page_status_history, cms.page_versions from public, anon, authenticated;
grant select on cms.pages, cms.page_status_history, cms.page_versions to authenticated;
grant all on cms.pages, cms.page_status_history, cms.page_versions to service_role;
create policy pages_editors on cms.pages for select to authenticated using (cms.can_write());
create policy page_history_editors on cms.page_status_history for select to authenticated using (cms.can_write());
create policy page_versions_editors on cms.page_versions for select to authenticated using (cms.can_write());

revoke execute on function cms.valid_page_blocks(jsonb), cms.reserved_slug(text), cms.fn_save_page(uuid, text, text, text, text, jsonb),
  cms.fn_page_transition(uuid, cms.page_status), cms.fn_public_page(text), cms.fn_public_page_slugs() from public;
grant execute on function cms.fn_save_page(uuid, text, text, text, text, jsonb), cms.fn_page_transition(uuid, cms.page_status) to authenticated;
grant execute on function cms.fn_public_page(text), cms.fn_public_page_slugs() to anon, authenticated, service_role;
