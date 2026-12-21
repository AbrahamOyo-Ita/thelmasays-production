-- ENG-006/007: private delivery notes, run sheet and consent-gated portfolio.
create table ops.engagement_delivery (
  booking_id uuid primary key references ops.bookings(id),
  business_unit_id uuid not null references core.business_units(id),
  contact_name text check(contact_name is null or char_length(contact_name) between 2 and 120),
  contact_phone text check(contact_phone is null or char_length(contact_phone) between 7 and 30),
  dress_code text check(dress_code is null or char_length(dress_code) <= 200),
  arrival_at timestamptz,
  run_sheet_path text,
  run_sheet_filename text,
  run_sheet_content_type text,
  run_sheet_size_bytes integer check(run_sheet_size_bytes is null or run_sheet_size_bytes between 1 and 10485760),
  run_sheet_key uuid,
  consent_source text check(consent_source is null or char_length(consent_source) between 5 and 500),
  consent_at timestamptz,
  portfolio_title text check(portfolio_title is null or char_length(portfolio_title) between 2 and 200),
  portfolio_summary text check(portfolio_summary is null or char_length(portfolio_summary) between 5 and 1000),
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((run_sheet_path is null and run_sheet_filename is null and run_sheet_content_type is null)
    or (run_sheet_path is not null and run_sheet_filename is not null and run_sheet_content_type is not null)),
  check(published_at is null or (consent_at is not null and portfolio_title is not null and portfolio_summary is not null))
);
create trigger engagement_delivery_updated before update on ops.engagement_delivery
  for each row execute function core.tg_set_updated_at();
alter table ops.engagement_delivery enable row level security;
revoke all on ops.engagement_delivery from public,anon,authenticated;
grant select on ops.engagement_delivery to authenticated;
grant all on ops.engagement_delivery to service_role;
create policy engagement_delivery_staff_read on ops.engagement_delivery for select to authenticated using (
  core.auth_has_permission('booking.read',business_unit_id));

create or replace function ops.fn_save_engagement_delivery(p_booking uuid,p_contact text,p_phone text,
  p_dress text,p_arrival timestamptz) returns void
language plpgsql security definer set search_path = '' as $$
declare b ops.bookings;
begin
  select * into b from ops.bookings where id=p_booking and kind='engagement' for update;
  if b.id is null then perform core.raise_error('NOT_FOUND','Engagement not found.'); end if;
  perform core.require_permission('booking.write',b.business_unit_id);
  if length(trim(coalesce(p_contact,''))) not between 2 and 120 or
    length(trim(coalesce(p_phone,''))) not between 7 and 30 or
    length(trim(coalesce(p_dress,''))) > 200 or p_arrival is null or
    (b.scheduled_start_at is not null and p_arrival>b.scheduled_start_at) then
    perform core.raise_error('VALIDATION_FAILED','Add a contact, dress code and arrival time.');
  end if;
  insert into ops.engagement_delivery(booking_id,business_unit_id,contact_name,contact_phone,dress_code,arrival_at)
    values(b.id,b.business_unit_id,trim(p_contact),trim(p_phone),nullif(trim(p_dress),''),p_arrival)
    on conflict(booking_id) do update set contact_name=excluded.contact_name,
      contact_phone=excluded.contact_phone,dress_code=excluded.dress_code,arrival_at=excluded.arrival_at;
end $$;

create or replace function ops.fn_attach_engagement_run_sheet(p_booking uuid,p_path text,p_filename text,
  p_type text,p_size integer,p_key uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare b ops.bookings; d ops.engagement_delivery;
begin
  select * into b from ops.bookings where id=p_booking and kind='engagement' for update;
  if b.id is null then perform core.raise_error('NOT_FOUND','Engagement not found.'); end if;
  perform core.require_permission('booking.write',b.business_unit_id);
  if p_key is null or p_path !~ '^engagement-run-sheets/[0-9a-f-]{36}/[0-9a-f-]{36}-[0-9a-f]{16}[.](pdf|jpg|png|webp)$'
    or p_filename is null or length(p_filename) not between 1 and 200
    or p_type not in ('application/pdf','image/jpeg','image/png','image/webp')
    or p_size not between 1 and 10485760 then
    perform core.raise_error('VALIDATION_FAILED','Choose a PDF or image under 10 MB.');
  end if;
  select * into d from ops.engagement_delivery where booking_id=p_booking for update;
  if d.run_sheet_key=p_key then
    if d.run_sheet_path<>p_path then perform core.raise_error('IDEMPOTENCY_CONFLICT','That upload key belongs to another file.'); end if;
    return;
  end if;
  insert into ops.engagement_delivery(booking_id,business_unit_id,run_sheet_path,run_sheet_filename,
    run_sheet_content_type,run_sheet_size_bytes,run_sheet_key)
    values(b.id,b.business_unit_id,p_path,p_filename,p_type,p_size,p_key)
    on conflict(booking_id) do update set run_sheet_path=excluded.run_sheet_path,
      run_sheet_filename=excluded.run_sheet_filename,run_sheet_content_type=excluded.run_sheet_content_type,
      run_sheet_size_bytes=excluded.run_sheet_size_bytes,run_sheet_key=excluded.run_sheet_key;
end $$;

create or replace function ops.fn_save_engagement_portfolio(p_booking uuid,p_title text,p_summary text,
  p_consent_source text) returns void
language plpgsql security definer set search_path = '' as $$
declare b ops.bookings;
begin
  select * into b from ops.bookings where id=p_booking and kind='engagement' for update;
  if b.id is null then perform core.raise_error('NOT_FOUND','Engagement not found.'); end if;
  perform core.require_permission('content.write',b.business_unit_id);
  if length(trim(coalesce(p_title,''))) not between 2 and 200 or
    length(trim(coalesce(p_summary,''))) not between 5 and 1000 or
    length(trim(coalesce(p_consent_source,''))) not between 5 and 500 then
    perform core.raise_error('VALIDATION_FAILED','Add approved copy and a record of organiser consent.');
  end if;
  insert into ops.engagement_delivery(booking_id,business_unit_id,portfolio_title,portfolio_summary,
    consent_source,consent_at)
    values(b.id,b.business_unit_id,trim(p_title),trim(p_summary),trim(p_consent_source),now())
    on conflict(booking_id) do update set portfolio_title=excluded.portfolio_title,
      portfolio_summary=excluded.portfolio_summary,consent_source=excluded.consent_source,
      consent_at=excluded.consent_at,published_at=null;
  perform audit.fn_log('engagement.portfolio_consent','booking',b.id,b.business_unit_id,
    jsonb_build_object('source',trim(p_consent_source)));
end $$;

create or replace function ops.fn_publish_engagement(p_booking uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare b ops.bookings; d ops.engagement_delivery;
begin
  select * into b from ops.bookings where id=p_booking and kind='engagement' for update;
  if b.id is null then perform core.raise_error('NOT_FOUND','Engagement not found.'); end if;
  perform core.require_permission('content.write',b.business_unit_id);
  select * into d from ops.engagement_delivery where booking_id=b.id for update;
  if b.status<>'completed' or d.consent_at is null or d.portfolio_title is null or d.portfolio_summary is null then
    perform core.raise_error('VALIDATION_FAILED','Complete the engagement and record organiser consent first.');
  end if;
  update ops.engagement_delivery set published_at=now() where booking_id=b.id;
  perform audit.fn_log('engagement.portfolio_published','booking',b.id,b.business_unit_id,
    jsonb_build_object('reference',b.reference));
end $$;

create or replace function core.fn_public_engagement_portfolio()
returns table(reference text,unit text,title text,summary text,published_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select b.reference,u.slug,d.portfolio_title,d.portfolio_summary,d.published_at
  from ops.engagement_delivery d join ops.bookings b on b.id=d.booking_id
  join core.business_units u on u.id=b.business_unit_id
  where d.published_at is not null and d.consent_at is not null and b.status='completed'
  order by d.published_at desc
$$;
revoke execute on function ops.fn_save_engagement_delivery(uuid,text,text,text,timestamptz),
  ops.fn_attach_engagement_run_sheet(uuid,text,text,text,integer,uuid),
  ops.fn_save_engagement_portfolio(uuid,text,text,text),ops.fn_publish_engagement(uuid),
  core.fn_public_engagement_portfolio() from public;
grant execute on function ops.fn_save_engagement_delivery(uuid,text,text,text,timestamptz),
  ops.fn_attach_engagement_run_sheet(uuid,text,text,text,integer,uuid),
  ops.fn_save_engagement_portfolio(uuid,text,text,text),ops.fn_publish_engagement(uuid)
  to authenticated,service_role;
grant execute on function core.fn_public_engagement_portfolio() to anon,authenticated,service_role;
