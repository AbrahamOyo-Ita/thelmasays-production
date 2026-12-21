-- ENG-101: Productions briefs remain CRM enquiries, with private files through FileStore.
create table ops.production_briefs (
  enquiry_id uuid primary key references crm.enquiries(id),
  business_unit_id uuid not null references core.business_units(id),
  service_key text not null check (service_key ~ '^[a-z0-9_-]+$'),
  summary text not null check (char_length(summary) between 10 and 5000),
  deliverables text not null check (char_length(deliverables) between 5 and 5000),
  deadline date not null,
  budget_range text not null check (char_length(budget_range) between 2 and 120),
  reference_links text[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (cardinality(reference_links) <= 5)
);
create trigger production_briefs_updated before update on ops.production_briefs
  for each row execute function core.tg_set_updated_at();
alter table ops.production_briefs enable row level security;
revoke all on ops.production_briefs from public,anon,authenticated;
grant select on ops.production_briefs to authenticated;
grant all on ops.production_briefs to service_role;
create policy production_brief_staff_read on ops.production_briefs for select to authenticated using (
  core.auth_has_permission('crm.enquiry.read',business_unit_id));

create table ops.production_brief_files (
  id uuid primary key default core.uuid_v7(),
  enquiry_id uuid not null references ops.production_briefs(enquiry_id),
  storage_path text not null unique,
  filename text not null check (char_length(filename) between 1 and 200),
  content_type text not null check (content_type in ('application/pdf','image/jpeg','image/png','image/webp')),
  size_bytes integer not null check (size_bytes between 1 and 10485760),
  idempotency_key uuid not null unique,
  created_at timestamptz not null default now()
);
create index production_brief_files_enquiry_idx on ops.production_brief_files(enquiry_id);
alter table ops.production_brief_files enable row level security;
revoke all on ops.production_brief_files from public,anon,authenticated;
grant select on ops.production_brief_files to authenticated;
grant all on ops.production_brief_files to service_role;
create policy production_brief_files_staff_read on ops.production_brief_files for select to authenticated using (
  exists(select 1 from ops.production_briefs b where b.enquiry_id=production_brief_files.enquiry_id
    and core.auth_has_permission('crm.enquiry.read',b.business_unit_id)));

create or replace function ops.fn_record_production_brief(p_enquiry uuid,p_details jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare e crm.enquiries; v_links text[];
begin
  select * into e from crm.enquiries where id=p_enquiry for update;
  if e.id is null then perform core.raise_error('NOT_FOUND','Enquiry not found.'); end if;
  perform core.require_permission('crm.enquiry.write',e.business_unit_id);
  if (select slug from core.business_units where id=e.business_unit_id)<>'productions' then
    perform core.raise_error('VALIDATION_FAILED','Choose Productions.');
  end if;
  if exists(select 1 from ops.production_briefs where enquiry_id=e.id) then return; end if;
  select coalesce(array_agg(value),'{}') into v_links from jsonb_array_elements_text(
    case when jsonb_typeof(p_details->'referenceLinks')='array' then p_details->'referenceLinks' else '[]'::jsonb end) value;
  if char_length(trim(coalesce(p_details->>'summary',''))) not between 10 and 5000
    or char_length(trim(coalesce(p_details->>'deliverables',''))) not between 5 and 5000
    or char_length(trim(coalesce(p_details->>'budgetRange',''))) not between 2 and 120
    or (p_details->>'deadline')::date <= (now() at time zone 'Africa/Lagos')::date
    or cardinality(v_links)>5 or exists(select 1 from unnest(v_links) link where link !~ '^https://') then
    perform core.raise_error('VALIDATION_FAILED','Check the production brief.');
  end if;
  insert into ops.production_briefs(enquiry_id,business_unit_id,service_key,summary,deliverables,
    deadline,budget_range,reference_links)
  values(e.id,e.business_unit_id,e.service_key,trim(p_details->>'summary'),trim(p_details->>'deliverables'),
    (p_details->>'deadline')::date,trim(p_details->>'budgetRange'),v_links);
  perform core.fn_emit_event('production.brief_submitted','enquiry',e.id,e.business_unit_id,
    jsonb_build_object('reference',e.reference));
end $$;

create or replace function ops.fn_attach_production_file(p_enquiry uuid,p_path text,p_filename text,
  p_type text,p_size integer,p_key uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_id uuid; v_unit uuid;
begin
  if p_key is null then perform core.raise_error('VALIDATION_FAILED','A request key is required.'); end if;
  perform pg_advisory_xact_lock(hashtextextended('idem:production-file:'||p_key::text,0));
  select id into v_id from ops.production_brief_files where idempotency_key=p_key;
  if v_id is not null then
    if not exists(select 1 from ops.production_brief_files where id=v_id and enquiry_id=p_enquiry
      and storage_path=p_path and filename=p_filename and content_type=p_type and size_bytes=p_size) then
      perform core.raise_error('IDEMPOTENCY_CONFLICT','This request key belongs to another file.');
    end if;
    return v_id;
  end if;
  select business_unit_id into v_unit from ops.production_briefs where enquiry_id=p_enquiry for update;
  if v_unit is null then perform core.raise_error('NOT_FOUND','Production brief not found.'); end if;
  perform core.require_permission('crm.enquiry.write',v_unit);
  if (select count(*) from ops.production_brief_files where enquiry_id=p_enquiry)>=5 then
    perform core.raise_error('VALIDATION_FAILED','This brief already has five files.');
  end if;
  if p_path not like 'production-briefs/'||p_enquiry::text||'/%' or p_filename is null
    or p_type not in ('application/pdf','image/jpeg','image/png','image/webp')
    or p_size not between 1 and 10485760 then
    perform core.raise_error('VALIDATION_FAILED','Check the file details.');
  end if;
  insert into ops.production_brief_files(enquiry_id,storage_path,filename,content_type,size_bytes,idempotency_key)
    values(p_enquiry,p_path,left(p_filename,200),p_type,p_size,p_key) returning id into v_id;
  perform core.fn_emit_event('production.brief_file_added','enquiry',p_enquiry,v_unit,
    jsonb_build_object('file_id',v_id));
  return v_id;
end $$;
revoke execute on function ops.fn_record_production_brief(uuid,jsonb),
  ops.fn_attach_production_file(uuid,text,text,text,integer,uuid) from public;
grant execute on function ops.fn_record_production_brief(uuid,jsonb),
  ops.fn_attach_production_file(uuid,text,text,text,integer,uuid) to service_role;
