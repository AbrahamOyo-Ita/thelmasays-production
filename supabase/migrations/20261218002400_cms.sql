-- WEB-002, WEB-004, WEB-007, WEB-011, WEB-012 (D-045): articles with editorial states, revisions, redirects and a double opt-in newsletter.

create schema if not exists cms;
grant usage on schema cms to anon, authenticated, service_role;

create type cms.article_status as enum ('draft', 'in_review', 'scheduled', 'published', 'archived');

create table cms.articles (
  id uuid primary key default core.uuid_v7(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) between 3 and 90),
  title text not null check (char_length(btrim(title)) between 3 and 140),
  excerpt text not null default '' check (char_length(excerpt) <= 300),
  body text not null default '' check (char_length(body) <= 60000),
  topic text not null default 'business' check (topic in ('business', 'events', 'hiring', 'leadership', 'community', 'careers')),
  author_name text not null default 'Thelma Benson' check (char_length(btrim(author_name)) between 2 and 80),
  cover_path text check (cover_path is null or cover_path ~ '^articles/[0-9a-f-]{36}\.(jpg|png|webp)$'),
  cover_alt text not null default '' check (char_length(cover_alt) <= 200),
  seo_title text not null default '' check (char_length(seo_title) <= 70),
  seo_description text not null default '' check (char_length(seo_description) < 160),
  status cms.article_status not null default 'draft',
  publish_at timestamptz,
  published_at timestamptz,
  ever_published boolean not null default false,
  created_by uuid references auth.users (id),
  updated_by uuid references auth.users (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (cover_path is null or char_length(btrim(cover_alt)) >= 3),
  check (status <> 'scheduled' or publish_at is not null)
);
create index articles_public_idx on cms.articles (status, published_at desc);
create trigger articles_updated before update on cms.articles for each row execute function core.tg_set_updated_at();

create table cms.article_status_history (
  id uuid primary key default core.uuid_v7(),
  article_id uuid not null references cms.articles (id),
  from_status cms.article_status,
  to_status cms.article_status not null,
  note text,
  actor_id uuid,
  created_at timestamptz not null default now()
);

create table cms.article_revisions (
  id uuid primary key default core.uuid_v7(),
  article_id uuid not null references cms.articles (id),
  number int not null,
  snapshot jsonb not null,
  created_by uuid,
  created_at timestamptz not null default now(),
  unique (article_id, number)
);

create table cms.redirects (
  from_path text primary key check (from_path ~ '^/[a-z0-9/-]+$'),
  to_path text not null check (to_path ~ '^/[a-z0-9/-]+$'),
  created_at timestamptz not null default now(),
  check (from_path <> to_path)
);

create or replace function cms.can_write() returns boolean language sql stable security definer set search_path = '' as $$
  select core.auth_has_permission('content.write', null) or core.auth_has_permission('content.publish', null)
$$;
create or replace function cms.can_publish() returns boolean language sql stable security definer set search_path = '' as $$
  select core.auth_has_permission('content.publish', null)
$$;

create or replace function cms.snapshot(a cms.articles) returns jsonb language sql immutable as $$
  select jsonb_build_object('title', a.title, 'slug', a.slug, 'excerpt', a.excerpt, 'body', a.body, 'topic', a.topic, 'author_name', a.author_name,
    'cover_path', a.cover_path, 'cover_alt', a.cover_alt, 'seo_title', a.seo_title, 'seo_description', a.seo_description)
$$;

-- Save content. Editors change drafts and articles in review; live articles need a publisher, and keep a revision.
create or replace function cms.fn_save_article(p_id uuid, p_title text, p_slug text, p_excerpt text, p_body text, p_topic text, p_author text,
  p_cover_path text, p_cover_alt text, p_seo_title text, p_seo_description text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  a cms.articles;
  v_id uuid;
  v_slug text := lower(btrim(p_slug));
begin
  if not cms.can_write() then perform core.raise_error('FORBIDDEN'); end if;
  if p_id is null then
    insert into cms.articles (title, slug, excerpt, body, topic, author_name, cover_path, cover_alt, seo_title, seo_description, created_by, updated_by)
    values (btrim(p_title), v_slug, btrim(coalesce(p_excerpt, '')), coalesce(p_body, ''), coalesce(p_topic, 'business'), coalesce(nullif(btrim(p_author), ''), 'Thelma Benson'),
      p_cover_path, btrim(coalesce(p_cover_alt, '')), btrim(coalesce(p_seo_title, '')), btrim(coalesce(p_seo_description, '')), auth.uid(), auth.uid())
    returning id into v_id;
    insert into cms.article_status_history (article_id, from_status, to_status, actor_id) values (v_id, null, 'draft', auth.uid());
    perform audit.fn_log('article.created', 'article', v_id, null, '{}');
    return v_id;
  end if;
  select * into a from cms.articles where id = p_id for update;
  if not found then perform core.raise_error('NOT_FOUND', 'Article not found.'); end if;
  if a.status in ('published', 'scheduled', 'archived') and not cms.can_publish() then
    perform core.raise_error('FORBIDDEN', 'Only a publisher can change a live or scheduled article. Ask them, or move it back to draft.');
  end if;
  if a.ever_published and a.slug <> v_slug then
    -- The new address is live again, so it no longer redirects. Earlier redirects follow to it, so there are no chains.
    delete from cms.redirects where from_path = '/insights/' || v_slug;
    update cms.redirects set to_path = '/insights/' || v_slug where to_path = '/insights/' || a.slug;
    insert into cms.redirects (from_path, to_path) values ('/insights/' || a.slug, '/insights/' || v_slug)
    on conflict (from_path) do update set to_path = excluded.to_path;
  end if;
  update cms.articles set title = btrim(p_title), slug = v_slug, excerpt = btrim(coalesce(p_excerpt, '')), body = coalesce(p_body, ''),
    topic = coalesce(p_topic, topic), author_name = coalesce(nullif(btrim(p_author), ''), author_name), cover_path = p_cover_path,
    cover_alt = btrim(coalesce(p_cover_alt, '')), seo_title = btrim(coalesce(p_seo_title, '')), seo_description = btrim(coalesce(p_seo_description, '')),
    updated_by = auth.uid()
  where id = a.id returning * into a;
  if a.status = 'published' then
    insert into cms.article_revisions (article_id, number, snapshot, created_by)
    values (a.id, coalesce((select max(number) from cms.article_revisions where article_id = a.id), 0) + 1, cms.snapshot(a), auth.uid());
    perform core.fn_emit_event('cms.article.updated', 'article', a.id, null, jsonb_build_object('slug', a.slug));
  end if;
  perform audit.fn_log('article.saved', 'article', a.id, null, '{}');
  return a.id;
exception when unique_violation then
  perform core.raise_error('VALIDATION_FAILED', 'That web address is taken. Choose another.');
  return null;
end $$;

create or replace function cms.fn_article_transition(p_id uuid, p_to cms.article_status, p_publish_at timestamptz default null, p_note text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare
  a cms.articles;
  v_from cms.article_status;
  v_system boolean := auth.uid() is null;
begin
  select * into a from cms.articles where id = p_id for update;
  if not found then perform core.raise_error('NOT_FOUND', 'Article not found.'); end if;
  v_from := a.status;
  if (a.status, p_to) not in (('draft', 'in_review'), ('in_review', 'draft'), ('draft', 'published'), ('in_review', 'published'), ('draft', 'scheduled'),
      ('in_review', 'scheduled'), ('scheduled', 'draft'), ('scheduled', 'published'), ('published', 'archived'), ('published', 'draft'), ('archived', 'draft')) then
    perform core.raise_error('INVALID_TRANSITION', format('An article cannot go from %s to %s.', a.status, p_to));
  end if;
  if not v_system then
    if p_to = 'in_review' or (a.status = 'in_review' and p_to = 'draft' and a.updated_by = auth.uid()) then
      if not cms.can_write() then perform core.raise_error('FORBIDDEN'); end if;
    elsif not cms.can_publish() then
      perform core.raise_error('FORBIDDEN', 'Only a publisher can do that.');
    end if;
  elsif not (a.status = 'scheduled' and p_to = 'published') then
    perform core.raise_error('FORBIDDEN');
  end if;
  if p_to in ('published', 'scheduled', 'in_review') then
    if char_length(btrim(a.body)) < 50 then perform core.raise_error('VALIDATION_FAILED', 'Write at least a few sentences before sending it on.'); end if;
    if char_length(btrim(a.excerpt)) < 20 then perform core.raise_error('VALIDATION_FAILED', 'Add a summary of at least 20 characters. It shows on cards and in search results.'); end if;
    if a.cover_path is null then perform core.raise_error('VALIDATION_FAILED', 'Add a cover image with a description.'); end if;
  end if;
  if p_to = 'scheduled' and (p_publish_at is null or p_publish_at <= now() + interval '5 minutes') then
    perform core.raise_error('VALIDATION_FAILED', 'Choose a time at least 5 minutes from now.');
  end if;
  update cms.articles set status = p_to,
    publish_at = case when p_to = 'scheduled' then p_publish_at else null end,
    published_at = case when p_to = 'published' then coalesce(case when a.ever_published then a.published_at end, now()) else published_at end,
    ever_published = ever_published or p_to = 'published'
  where id = a.id returning * into a;
  insert into cms.article_status_history (article_id, from_status, to_status, note, actor_id)
  values (a.id, v_from, p_to, nullif(btrim(p_note), ''), auth.uid());
  perform audit.fn_log('article.' || p_to::text, 'article', a.id, null, jsonb_build_object('from', v_from));
  if p_to = 'published' then
    insert into cms.article_revisions (article_id, number, snapshot, created_by)
    values (a.id, coalesce((select max(number) from cms.article_revisions where article_id = a.id), 0) + 1, cms.snapshot(a), auth.uid());
  end if;
  perform core.fn_emit_event('cms.article.' || p_to::text, 'article', a.id, null, jsonb_build_object('slug', a.slug));
end $$;

-- WEB-004: restore a revision into the article. Live articles stay live with the restored text, and that is a new revision.
create or replace function cms.fn_restore_revision(p_revision uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  r cms.article_revisions;
  s jsonb;
begin
  select * into r from cms.article_revisions where id = p_revision;
  if not found then perform core.raise_error('NOT_FOUND', 'Revision not found.'); end if;
  if not cms.can_publish() then perform core.raise_error('FORBIDDEN', 'Only a publisher can restore a revision.'); end if;
  s := r.snapshot;
  perform cms.fn_save_article(r.article_id, s ->> 'title', s ->> 'slug', s ->> 'excerpt', s ->> 'body', s ->> 'topic', s ->> 'author_name',
    s ->> 'cover_path', s ->> 'cover_alt', s ->> 'seo_title', s ->> 'seo_description');
  perform audit.fn_log('article.revision_restored', 'article', r.article_id, null, jsonb_build_object('revision', r.number));
end $$;

-- Cron: publish scheduled articles whose time has come.
create or replace function cms.fn_publish_due() returns setof text
language plpgsql security definer set search_path = '' as $$
declare
  v record;
begin
  for v in select id, slug from cms.articles where status = 'scheduled' and publish_at <= now() order by publish_at limit 50 for update skip locked loop
    perform cms.fn_article_transition(v.id, 'published');
    return next v.slug;
  end loop;
end $$;

-- ---------------------------------------------------------------- public reads
create or replace function cms.fn_public_articles(p_limit int default 24, p_topic text default null, p_offset int default 0)
returns table (slug text, title text, excerpt text, topic text, author_name text, cover_path text, cover_alt text, published_at timestamptz, words int)
language sql stable security definer set search_path = '' as $$
  select a.slug, a.title, a.excerpt, a.topic, a.author_name, a.cover_path, a.cover_alt, a.published_at,
    coalesce(array_length(regexp_split_to_array(btrim(a.body), '\s+'), 1), 0)
  from cms.articles a where a.status = 'published' and (p_topic is null or a.topic = p_topic)
  order by a.published_at desc limit least(greatest(p_limit, 1), 500) offset greatest(p_offset, 0)
$$;

create or replace function cms.fn_public_article(p_slug text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select to_jsonb(x) from (
    select a.slug, a.title, a.excerpt, a.body, a.topic, a.author_name, a.cover_path, a.cover_alt, a.seo_title, a.seo_description, a.published_at, a.updated_at
    from cms.articles a where a.slug = lower(btrim(p_slug)) and a.status = 'published') x
$$;

create or replace function cms.fn_redirect(p_path text) returns text
language sql stable security definer set search_path = '' as $$
  select to_path from cms.redirects where from_path = p_path
$$;

-- ---------------------------------------------------------------- newsletter (WEB-011)
create table cms.subscribers (
  id uuid primary key default core.uuid_v7(),
  email text not null unique check (email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  status text not null default 'pending' check (status in ('pending', 'confirmed', 'unsubscribed')),
  source text not null default 'insights' check (source ~ '^[a-z_]{2,30}$'),
  policy_version text not null check (char_length(policy_version) between 1 and 40),
  token_hash bytea not null check (octet_length(token_hash) = 32),
  confirmed_at timestamptz,
  unsubscribed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index subscribers_token_idx on cms.subscribers (token_hash);
create trigger subscribers_updated before update on cms.subscribers for each row execute function core.tg_set_updated_at();

-- Sign-up always looks the same to the caller, so the form cannot reveal who is already subscribed. Returns true when an email should go out.
create or replace function cms.fn_subscribe(p_email text, p_source text, p_policy_version text, p_token_hash bytea) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  v_email text := lower(btrim(coalesce(p_email, '')));
  s cms.subscribers;
begin
  if v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' or char_length(v_email) > 200 then perform core.raise_error('VALIDATION_FAILED', 'Enter a valid email.'); end if;
  select * into s from cms.subscribers where email = v_email for update;
  if found and s.status = 'confirmed' then return false; end if;
  if found and s.status = 'pending' and s.updated_at > now() - interval '10 minutes' then return false; end if;
  insert into cms.subscribers (email, source, policy_version, token_hash) values (v_email, coalesce(p_source, 'insights'), p_policy_version, p_token_hash)
  on conflict (email) do update set status = 'pending', token_hash = excluded.token_hash, policy_version = excluded.policy_version, source = excluded.source, unsubscribed_at = null;
  return true;
end $$;

create or replace function cms.fn_confirm_subscription(p_token_hash bytea) returns text
language plpgsql security definer set search_path = '' as $$
declare
  s cms.subscribers;
begin
  select * into s from cms.subscribers where token_hash = p_token_hash for update;
  if not found then return 'not_found'; end if;
  if s.status = 'pending' then
    if s.updated_at < now() - interval '7 days' then return 'expired'; end if;
    update cms.subscribers set status = 'confirmed', confirmed_at = now() where id = s.id;
    perform audit.fn_log('newsletter.confirmed', 'subscriber', s.id, null, jsonb_build_object('policy_version', s.policy_version, 'source', s.source));
    return 'confirmed';
  end if;
  return s.status;
end $$;

create or replace function cms.fn_unsubscribe(p_token_hash bytea) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  update cms.subscribers set status = 'unsubscribed', unsubscribed_at = now() where token_hash = p_token_hash and status <> 'unsubscribed';
  return found;
end $$;

-- ---------------------------------------------------------------- access
alter table cms.articles enable row level security;
alter table cms.article_status_history enable row level security;
alter table cms.article_revisions enable row level security;
alter table cms.redirects enable row level security;
alter table cms.subscribers enable row level security;
revoke all on all tables in schema cms from public, anon, authenticated;
grant select on cms.articles, cms.article_status_history, cms.article_revisions, cms.redirects to authenticated, service_role;
grant select on cms.subscribers to service_role;
create policy articles_editors on cms.articles for select to authenticated using (cms.can_write());
create policy article_history_editors on cms.article_status_history for select to authenticated using (cms.can_write());
create policy article_revisions_editors on cms.article_revisions for select to authenticated using (cms.can_write());
create policy redirects_editors on cms.redirects for select to authenticated using (cms.can_write());
-- Subscribers: no staff policy. Emails are reached only by the service role for sending.

revoke execute on all functions in schema cms from public;
grant execute on function cms.can_write(), cms.can_publish() to authenticated, service_role;
grant execute on function cms.fn_save_article(uuid, text, text, text, text, text, text, text, text, text, text), cms.fn_article_transition(uuid, cms.article_status, timestamptz, text),
  cms.fn_restore_revision(uuid) to authenticated;
grant execute on function cms.fn_article_transition(uuid, cms.article_status, timestamptz, text), cms.fn_publish_due(),
  cms.fn_subscribe(text, text, text, bytea), cms.fn_confirm_subscription(bytea), cms.fn_unsubscribe(bytea) to service_role;
grant execute on function cms.fn_public_articles(int, text, int), cms.fn_public_article(text), cms.fn_redirect(text) to anon, authenticated, service_role;

insert into ntf.rules (event_type, category, priority, audience, permission_key, title, body, deep_link) values
  ('cms.article.in_review', 'content', 'normal', 'permission', 'content.publish', 'An article is waiting for review.', 'Open it to publish or send it back.', '/admin/content');
