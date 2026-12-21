-- ENG-001/002: public forms create CRM enquiries; the calendar label is staff-only.
create type ops.engagement_calendar_label as enum ('available','tentative_conflict','conflict');
create table ops.engagement_requests (
  enquiry_id uuid primary key references crm.enquiries(id),
  business_unit_id uuid not null references core.business_units(id),
  organiser text not null check (char_length(organiser) between 2 and 120),
  organisation text not null check (char_length(organisation) between 2 and 160),
  event_name text not null check (char_length(event_name) between 2 and 200),
  event_type text not null check (char_length(event_type) between 2 and 120),
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  venue text not null check (char_length(venue) between 2 and 200),
  city text not null check (char_length(city) between 2 and 120),
  audience_size integer not null check (audience_size between 1 and 1000000),
  budget_range text not null check (char_length(budget_range) between 2 and 120),
  recording_permission boolean not null,
  travel_required boolean not null,
  topic text check (char_length(topic) <= 300),
  audience_profile text check (char_length(audience_profile) <= 500),
  calendar_label ops.engagement_calendar_label not null,
  run_sheet_storage_key text,
  contact_on_day text,
  dress_code text,
  arrival_at timestamptz,
  organiser_consent_at timestamptz,
  portfolio_approved_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_at > starts_at and ends_at <= starts_at + interval '7 days'),
  check (portfolio_approved_at is null or organiser_consent_at is not null)
);
create trigger engagement_requests_updated before update on ops.engagement_requests
  for each row execute function core.tg_set_updated_at();
create index engagement_requests_calendar_idx on ops.engagement_requests (starts_at,ends_at);
alter table ops.engagement_requests enable row level security;
revoke all on ops.engagement_requests from public,anon,authenticated;
grant select on ops.engagement_requests to authenticated;
grant all on ops.engagement_requests to service_role;
create policy engagement_requests_staff_read on ops.engagement_requests for select to authenticated using (
  core.auth_has_permission('crm.enquiry.read',business_unit_id));

create or replace function ops.fn_record_engagement_request(p_enquiry uuid,p_details jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare e crm.enquiries; v_start timestamptz; v_end timestamptz;
  v_label ops.engagement_calendar_label; v_resource uuid;
begin
  select * into e from crm.enquiries where id=p_enquiry for update;
  if e.id is null then perform core.raise_error('NOT_FOUND','Enquiry not found.'); end if;
  perform core.require_permission('crm.enquiry.write',e.business_unit_id);
  if (select slug from core.business_units where id=e.business_unit_id) not in ('compere','speaking') then
    perform core.raise_error('VALIDATION_FAILED','Choose Compere or Speaking.');
  end if;
  if exists (select 1 from ops.engagement_requests where enquiry_id=e.id) then return; end if;
  if p_details is null or nullif(trim(p_details->>'organiser'),'') is null
    or nullif(trim(p_details->>'organisation'),'') is null
    or nullif(trim(p_details->>'eventName'),'') is null
    or nullif(trim(p_details->>'eventType'),'') is null
    or nullif(trim(p_details->>'venue'),'') is null
    or nullif(trim(p_details->>'city'),'') is null
    or nullif(trim(p_details->>'budgetRange'),'') is null
    or p_details->>'recordingPermission' not in ('true','false')
    or p_details->>'travelRequired' not in ('true','false')
    or (select slug from core.business_units where id=e.business_unit_id)='speaking'
      and (nullif(trim(p_details->>'topic'),'') is null or nullif(trim(p_details->>'audienceProfile'),'') is null) then
    perform core.raise_error('VALIDATION_FAILED','Complete the event details.');
  end if;
  v_start := (p_details->>'startsAt')::timestamptz;
  v_end := (p_details->>'endsAt')::timestamptz;
  if v_start is null or v_end is null or v_start <= now() or v_end <= v_start
    or v_end > v_start + interval '7 days' then
    perform core.raise_error('VALIDATION_FAILED','Choose a future event time.');
  end if;
  select id into v_resource from ops.resources where key='thelma';
  v_label := case
    when exists (select 1 from ops.resource_reservations r where r.resource_id=v_resource
      and r.status='confirmed' and r.protected_during && tstzrange(v_start,v_end,'[)')) then 'conflict'::ops.engagement_calendar_label
    when exists (select 1 from ops.resource_reservations r where r.resource_id=v_resource
      and r.status='held' and r.protected_during && tstzrange(v_start,v_end,'[)')) then 'tentative_conflict'::ops.engagement_calendar_label
    else 'available'::ops.engagement_calendar_label end;
  insert into ops.engagement_requests(enquiry_id,business_unit_id,organiser,organisation,event_name,
    event_type,starts_at,ends_at,venue,city,audience_size,budget_range,recording_permission,
    travel_required,topic,audience_profile,calendar_label)
  values(e.id,e.business_unit_id,trim(p_details->>'organiser'),trim(p_details->>'organisation'),
    trim(p_details->>'eventName'),trim(p_details->>'eventType'),v_start,v_end,
    trim(p_details->>'venue'),trim(p_details->>'city'),(p_details->>'audienceSize')::integer,
    trim(p_details->>'budgetRange'),(p_details->>'recordingPermission')::boolean,
    (p_details->>'travelRequired')::boolean,nullif(trim(p_details->>'topic'),''),
    nullif(trim(p_details->>'audienceProfile'),''),v_label);
  perform core.fn_emit_event('engagement.requested','enquiry',e.id,e.business_unit_id,
    jsonb_build_object('calendar_label',v_label));
end $$;
revoke execute on function ops.fn_record_engagement_request(uuid,jsonb) from public;
grant execute on function ops.fn_record_engagement_request(uuid,jsonb) to service_role;
