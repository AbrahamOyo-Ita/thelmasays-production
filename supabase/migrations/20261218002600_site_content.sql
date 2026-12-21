-- WEB-005, WEB-006, WEB-013 (D-051): the words and prices on the business and service cards, the policies,
-- and the announcement banner are CMS records. Editors change a draft; a publisher puts it live. A price goes live
-- only with a publisher's approval, recorded by name and time. Without an approved price, the site says Request a quote.

-- ---------------------------------------------------------------- business and service cards
create table cms.site_blocks (
  key text primary key check (key ~ '^(business|service)\.[a-z0-9-]+$'),
  label text not null,
  draft jsonb not null default '{}',
  live jsonb,
  draft_price_mode text not null default 'quote' check (draft_price_mode in ('quote', 'from', 'fixed')),
  draft_price_kobo bigint check (draft_price_kobo is null or draft_price_kobo > 0),
  live_price_mode text not null default 'quote' check (live_price_mode in ('quote', 'from', 'fixed')),
  live_price_kobo bigint check (live_price_kobo is null or live_price_kobo > 0),
  price_approved_by uuid references auth.users (id),
  price_approved_at timestamptz,
  updated_by uuid references auth.users (id),
  published_by uuid references auth.users (id),
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((draft_price_mode = 'quote') = (draft_price_kobo is null)),
  check ((live_price_mode = 'quote') = (live_price_kobo is null))
);
create trigger site_blocks_updated before update on cms.site_blocks for each row execute function core.tg_set_updated_at();

insert into cms.site_blocks (key, label) values
  ('business.crystal-clean', 'Crystal Clean'), ('business.recruitment', 'Recruitment Academy'), ('business.training', 'Training'),
  ('business.herhaven', 'HerHaven'), ('business.conference', 'HerHaven Conference'), ('business.productions', 'ThelmaSays Productions'),
  ('service.speaking', 'Speaking'), ('service.compere', 'Compere'), ('service.coaching', 'Coaching'), ('service.productions', 'Productions');

-- Only these text fields, at these lengths. Anything else in the draft is refused.
create or replace function cms.valid_block(p jsonb) returns boolean language sql immutable as $$
  select jsonb_typeof(p) = 'object'
    and not exists (select 1 from jsonb_object_keys(p) k where k not in ('name', 'line', 'points', 'cta_label'))
    and char_length(coalesce(p ->> 'name', 'x')) between 1 and 80
    and char_length(coalesce(p ->> 'line', '')) <= 240
    and char_length(coalesce(p ->> 'cta_label', 'x')) between 1 and 40
    and (p -> 'points' is null or (jsonb_typeof(p -> 'points') = 'array' and jsonb_array_length(p -> 'points') <= 5
      and not exists (select 1 from jsonb_array_elements(p -> 'points') e where jsonb_typeof(e) <> 'string' or char_length(e #>> '{}') > 120)))
$$;

create or replace function cms.fn_save_block(p_key text, p_draft jsonb, p_price_mode text, p_price_kobo bigint) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not cms.can_write() then perform core.raise_error('FORBIDDEN'); end if;
  if not cms.valid_block(coalesce(p_draft, '{}')) then perform core.raise_error('VALIDATION_FAILED', 'Check the lengths: name up to 80, line up to 240, up to 5 points of 120.'); end if;
  if (p_price_mode = 'quote') <> (p_price_kobo is null) then perform core.raise_error('VALIDATION_FAILED', 'Enter a price, or choose Request a quote.'); end if;
  update cms.site_blocks set draft = p_draft, draft_price_mode = p_price_mode, draft_price_kobo = p_price_kobo, updated_by = auth.uid() where key = p_key;
  if not found then perform core.raise_error('NOT_FOUND', 'Card not found.'); end if;
  perform audit.fn_log('site_block.saved', 'site_block', null, null, jsonb_build_object('key', p_key));
end $$;

-- WEB-006: publishing is the price approval. The approver is recorded whenever the live price changes.
create or replace function cms.fn_publish_block(p_key text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  b cms.site_blocks;
  v_price_changed boolean;
begin
  if not cms.can_publish() then perform core.raise_error('FORBIDDEN', 'Only a publisher can put changes and prices live.'); end if;
  select * into b from cms.site_blocks where key = p_key for update;
  if not found then perform core.raise_error('NOT_FOUND', 'Card not found.'); end if;
  v_price_changed := b.draft_price_mode is distinct from b.live_price_mode or b.draft_price_kobo is distinct from b.live_price_kobo;
  update cms.site_blocks set live = case when draft = '{}'::jsonb then null else draft end, live_price_mode = draft_price_mode, live_price_kobo = draft_price_kobo,
    published_by = auth.uid(), published_at = now(),
    price_approved_by = case when v_price_changed then auth.uid() else price_approved_by end,
    price_approved_at = case when v_price_changed then now() else price_approved_at end
  where key = p_key;
  perform audit.fn_log(case when v_price_changed then 'site_block.price_approved' else 'site_block.published' end, 'site_block', null, null,
    jsonb_build_object('key', p_key, 'price_mode', b.draft_price_mode, 'price_kobo', b.draft_price_kobo));
end $$;

create or replace function cms.fn_public_blocks() returns table (key text, content jsonb, price_mode text, price_kobo bigint)
language sql stable security definer set search_path = '' as $$
  select key, live, live_price_mode, live_price_kobo from cms.site_blocks where live is not null or live_price_mode <> 'quote'
$$;

-- ---------------------------------------------------------------- policies (WEB-005), versioned
create table cms.policies (
  slug text primary key check (slug ~ '^[a-z-]{3,40}$'),
  title text not null check (char_length(title) between 3 and 80),
  draft_body text not null default '' check (char_length(draft_body) <= 60000),
  body text,
  version int not null default 0,
  published_at timestamptz,
  updated_by uuid references auth.users (id),
  updated_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);
create trigger policies_updated before update on cms.policies for each row execute function core.tg_set_updated_at();
insert into cms.policies (slug, title) values ('privacy', 'Privacy notice'), ('terms', 'Terms of use'), ('booking-and-refunds', 'Booking and refunds');

create table cms.policy_versions (
  slug text not null references cms.policies (slug),
  version int not null,
  title text not null,
  body text not null,
  published_by uuid references auth.users (id),
  published_at timestamptz not null default now(),
  primary key (slug, version)
);

create or replace function cms.fn_save_policy(p_slug text, p_title text, p_body text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not cms.can_write() then perform core.raise_error('FORBIDDEN'); end if;
  update cms.policies set title = btrim(p_title), draft_body = coalesce(p_body, ''), updated_by = auth.uid() where slug = p_slug;
  if not found then perform core.raise_error('NOT_FOUND', 'Policy not found.'); end if;
end $$;

create or replace function cms.fn_publish_policy(p_slug text) returns int
language plpgsql security definer set search_path = '' as $$
declare
  p cms.policies;
begin
  if not cms.can_publish() then perform core.raise_error('FORBIDDEN', 'Only a publisher can publish a policy.'); end if;
  select * into p from cms.policies where slug = p_slug for update;
  if not found then perform core.raise_error('NOT_FOUND', 'Policy not found.'); end if;
  if char_length(btrim(p.draft_body)) < 200 then perform core.raise_error('VALIDATION_FAILED', 'A policy needs at least a few paragraphs. Paste the reviewed text.'); end if;
  if p.body is not distinct from p.draft_body then perform core.raise_error('VALIDATION_FAILED', 'Nothing has changed since the last version.'); end if;
  update cms.policies set body = draft_body, version = version + 1, published_at = now() where slug = p_slug;
  insert into cms.policy_versions (slug, version, title, body, published_by) values (p_slug, p.version + 1, p.title, p.draft_body, auth.uid());
  perform audit.fn_log('policy.published', 'policy', null, null, jsonb_build_object('slug', p_slug, 'version', p.version + 1));
  return p.version + 1;
end $$;

create or replace function cms.fn_public_policies() returns table (slug text, title text, version int, body text, published_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select slug, title, version, body, published_at from cms.policies where body is not null order by slug
$$;

-- ---------------------------------------------------------------- announcement banner (WEB-013)
create table cms.announcements (
  id uuid primary key default core.uuid_v7(),
  message text not null check (char_length(btrim(message)) between 3 and 140),
  link_href text check (link_href is null or link_href ~ '^(/[a-z0-9/#?=&-]*|https://[^\s<>"'']+)$'),
  link_label text check (link_label is null or char_length(link_label) between 2 and 30),
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  created_by uuid references auth.users (id),
  created_at timestamptz not null default now(),
  ended_at timestamptz,
  check (ends_at > starts_at),
  check ((link_href is null) = (link_label is null))
);

create or replace function cms.fn_save_announcement(p_message text, p_href text, p_label text, p_starts timestamptz, p_ends timestamptz) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
begin
  if not cms.can_publish() then perform core.raise_error('FORBIDDEN', 'Only a publisher can put up a banner.'); end if;
  if p_ends <= now() then perform core.raise_error('VALIDATION_FAILED', 'The end must be in the future.'); end if;
  -- One banner at a time: a new one ends any that overlap.
  update cms.announcements set ended_at = now() where ended_at is null and ends_at > now();
  insert into cms.announcements (message, link_href, link_label, starts_at, ends_at, created_by)
  values (btrim(p_message), nullif(btrim(p_href), ''), nullif(btrim(p_label), ''), p_starts, p_ends, auth.uid()) returning id into v_id;
  perform audit.fn_log('announcement.saved', 'announcement', v_id, null, '{}');
  return v_id;
end $$;

create or replace function cms.fn_end_announcement(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not cms.can_publish() then perform core.raise_error('FORBIDDEN'); end if;
  update cms.announcements set ended_at = now() where id = p_id and ended_at is null;
  perform audit.fn_log('announcement.ended', 'announcement', p_id, null, '{}');
end $$;

create or replace function cms.fn_public_announcement() returns table (message text, link_href text, link_label text, ends_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select message, link_href, link_label, ends_at from cms.announcements
  where ended_at is null and starts_at <= now() and ends_at > now() order by starts_at desc limit 1
$$;

-- ---------------------------------------------------------------- access
alter table cms.site_blocks enable row level security;
alter table cms.policies enable row level security;
alter table cms.policy_versions enable row level security;
alter table cms.announcements enable row level security;
revoke all on cms.site_blocks, cms.policies, cms.policy_versions, cms.announcements from public, anon, authenticated;
grant select on cms.site_blocks, cms.policies, cms.policy_versions, cms.announcements to authenticated;
grant all on cms.site_blocks, cms.policies, cms.policy_versions, cms.announcements to service_role;
create policy site_blocks_editors on cms.site_blocks for select to authenticated using (cms.can_write());
create policy policies_editors on cms.policies for select to authenticated using (cms.can_write());
create policy policy_versions_editors on cms.policy_versions for select to authenticated using (cms.can_write());
create policy announcements_editors on cms.announcements for select to authenticated using (cms.can_write());

revoke execute on function cms.valid_block(jsonb), cms.fn_save_block(text, jsonb, text, bigint), cms.fn_publish_block(text), cms.fn_public_blocks(),
  cms.fn_save_policy(text, text, text), cms.fn_publish_policy(text), cms.fn_public_policies(),
  cms.fn_save_announcement(text, text, text, timestamptz, timestamptz), cms.fn_end_announcement(uuid), cms.fn_public_announcement() from public;
grant execute on function cms.fn_save_block(text, jsonb, text, bigint), cms.fn_publish_block(text), cms.fn_save_policy(text, text, text), cms.fn_publish_policy(text),
  cms.fn_save_announcement(text, text, text, timestamptz, timestamptz), cms.fn_end_announcement(uuid) to authenticated;
grant execute on function cms.fn_public_blocks(), cms.fn_public_policies(), cms.fn_public_announcement() to anon, authenticated, service_role;
