-- ENG-102/106: a Won brief becomes one project; public portfolio needs client consent and approval.
create type ops.production_project_status as enum ('active','completed','cancelled');
create table ops.production_projects (
  id uuid primary key default core.uuid_v7(),
  enquiry_id uuid not null unique references crm.enquiries(id),
  reference text not null unique,
  business_unit_id uuid not null references core.business_units(id),
  customer_id uuid not null references crm.customers(id),
  status ops.production_project_status not null default 'active',
  idempotency_key uuid not null unique,
  portfolio_title text check (portfolio_title is null or char_length(portfolio_title) between 2 and 200),
  portfolio_summary text check (portfolio_summary is null or char_length(portfolio_summary) between 5 and 1000),
  consent_source text check (consent_source is null or char_length(consent_source) between 5 and 500),
  consent_at timestamptz,
  portfolio_approved_at timestamptz,
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references auth.users(id),
  check (consent_at is null or consent_source is not null),
  check (published_at is null or (consent_at is not null and portfolio_approved_at is not null))
);
create trigger production_projects_updated before update on ops.production_projects
  for each row execute function core.tg_set_updated_at();
alter table ops.production_projects enable row level security;
revoke all on ops.production_projects from public,anon,authenticated;
grant select on ops.production_projects to authenticated;
grant all on ops.production_projects to service_role;
create policy production_project_staff_read on ops.production_projects for select to authenticated using (
  core.auth_has_permission('booking.read',business_unit_id) or core.auth_has_permission('crm.enquiry.read',business_unit_id));

create table ops.production_project_transitions (
  from_status ops.production_project_status not null,
  to_status ops.production_project_status not null,
  primary key(from_status,to_status)
);
insert into ops.production_project_transitions values ('active','completed'),('active','cancelled');
revoke all on ops.production_project_transitions from public,anon,authenticated;
grant select on ops.production_project_transitions to authenticated;
grant all on ops.production_project_transitions to service_role;
alter table ops.production_project_transitions enable row level security;
create policy production_project_transitions_staff_read on ops.production_project_transitions
  for select to authenticated using(core.auth_is_staff());
create table ops.production_project_history (
  id uuid primary key default core.uuid_v7(),
  project_id uuid not null references ops.production_projects(id),
  from_status ops.production_project_status,
  to_status ops.production_project_status not null,
  reason text,
  actor_id uuid,
  created_at timestamptz not null default now()
);
alter table ops.production_project_history enable row level security;
revoke all on ops.production_project_history from public,anon,authenticated;
grant select on ops.production_project_history to authenticated;
grant all on ops.production_project_history to service_role;
create policy production_project_history_staff_read on ops.production_project_history for select to authenticated using (
  exists(select 1 from ops.production_projects p where p.id=project_id
    and core.auth_has_permission('booking.read',p.business_unit_id)));

create or replace function ops.fn_convert_production_enquiry(p_enquiry uuid,p_key uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare e crm.enquiries; v_id uuid;
begin
  if p_key is null then perform core.raise_error('VALIDATION_FAILED','A request key is required.'); end if;
  perform pg_advisory_xact_lock(hashtextextended('idem:production-project:'||p_key::text,0));
  select id into v_id from ops.production_projects where idempotency_key=p_key;
  if v_id is not null then
    if not exists(select 1 from ops.production_projects where id=v_id and enquiry_id=p_enquiry) then
      perform core.raise_error('IDEMPOTENCY_CONFLICT','This key belongs to another project.');
    end if;
    return v_id;
  end if;
  select * into e from crm.enquiries where id=p_enquiry for update;
  if e.id is null then perform core.raise_error('NOT_FOUND','Enquiry not found.'); end if;
  perform core.require_permission('booking.write',e.business_unit_id);
  if e.status<>'won' or (select slug from core.business_units where id=e.business_unit_id)<>'productions'
    or not exists(select 1 from ops.production_briefs where enquiry_id=e.id) then
    perform core.raise_error('INVALID_TRANSITION','Win a Productions brief before creating a project.');
  end if;
  select id into v_id from ops.production_projects where enquiry_id=e.id;
  if v_id is not null then return v_id; end if;
  insert into ops.production_projects(enquiry_id,reference,business_unit_id,customer_id,idempotency_key,created_by)
    values(e.id,e.reference,e.business_unit_id,e.customer_id,p_key,auth.uid()) returning id into v_id;
  insert into ops.production_project_history(project_id,to_status,actor_id) values(v_id,'active',auth.uid());
  perform core.fn_emit_event('production.project_created','project',v_id,e.business_unit_id,
    jsonb_build_object('enquiry_id',e.id,'reference',e.reference));
  return v_id;
end $$;

create or replace function ops.fn_production_project_transition(p_project uuid,p_to ops.production_project_status,
  p_reason text default null) returns ops.production_project_status
language plpgsql security definer set search_path = '' as $$
declare p ops.production_projects;
begin
  select * into p from ops.production_projects where id=p_project for update;
  if p.id is null then perform core.raise_error('NOT_FOUND','Project not found.'); end if;
  perform core.require_permission('booking.write',p.business_unit_id);
  if not exists(select 1 from ops.production_project_transitions where from_status=p.status and to_status=p_to) then
    perform core.raise_error('INVALID_TRANSITION','That project move is not allowed.');
  end if;
  if p_to='cancelled' and nullif(trim(p_reason),'') is null then
    perform core.raise_error('VALIDATION_FAILED','Add a cancellation reason.');
  end if;
  update ops.production_projects set status=p_to where id=p.id;
  insert into ops.production_project_history(project_id,from_status,to_status,reason,actor_id)
    values(p.id,p.status,p_to,nullif(trim(p_reason),''),auth.uid());
  perform core.fn_emit_event('production.project_'||p_to::text,'project',p.id,p.business_unit_id,
    jsonb_build_object('reference',p.reference));
  return p_to;
end $$;

create or replace function ops.fn_set_production_portfolio_copy(p_project uuid,p_title text,p_summary text) returns void
language plpgsql security definer set search_path = '' as $$
declare p ops.production_projects;
begin
  select * into p from ops.production_projects where id=p_project for update;
  if p.id is null then perform core.raise_error('NOT_FOUND','Project not found.'); end if;
  perform core.require_permission('content.write',p.business_unit_id);
  if char_length(trim(coalesce(p_title,''))) not between 2 and 200
    or char_length(trim(coalesce(p_summary,''))) not between 5 and 1000 then
    perform core.raise_error('VALIDATION_FAILED','Add approved portfolio copy.');
  end if;
  update ops.production_projects set portfolio_title=trim(p_title),portfolio_summary=trim(p_summary),
    portfolio_approved_at=null,published_at=null where id=p.id;
end $$;

create or replace function ops.fn_record_production_consent(p_project uuid,p_source text) returns void
language plpgsql security definer set search_path = '' as $$
declare p ops.production_projects;
begin
  select * into p from ops.production_projects where id=p_project for update;
  if p.id is null then perform core.raise_error('NOT_FOUND','Project not found.'); end if;
  perform core.require_permission('content.write',p.business_unit_id);
  if char_length(trim(coalesce(p_source,''))) not between 5 and 500 then
    perform core.raise_error('VALIDATION_FAILED','Record where the client gave consent.');
  end if;
  update ops.production_projects set consent_source=trim(p_source),consent_at=now(),
    portfolio_approved_at=null,published_at=null where id=p.id;
  perform audit.fn_log('production.portfolio_consent','project',p.id,p.business_unit_id,
    jsonb_build_object('source',trim(p_source)));
end $$;

create or replace function ops.fn_publish_production_project(p_project uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare p ops.production_projects;
begin
  select * into p from ops.production_projects where id=p_project for update;
  if p.id is null then perform core.raise_error('NOT_FOUND','Project not found.'); end if;
  perform core.require_permission('content.write',p.business_unit_id);
  if p.status<>'completed' or p.consent_at is null or p.consent_source is null
    or p.portfolio_title is null or p.portfolio_summary is null then
    perform core.raise_error('VALIDATION_FAILED','Complete the project, approved copy and client consent first.');
  end if;
  update ops.production_projects set portfolio_approved_at=now(),published_at=now() where id=p.id;
  perform audit.fn_log('production.portfolio_published','project',p.id,p.business_unit_id,
    jsonb_build_object('reference',p.reference));
end $$;

create or replace function core.fn_public_production_portfolio()
returns table(reference text,title text,summary text,published_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select p.reference,p.portfolio_title,p.portfolio_summary,p.published_at
  from ops.production_projects p where p.published_at is not null and p.consent_at is not null
    and p.portfolio_approved_at is not null and p.status='completed'
  order by p.published_at desc
$$;

revoke execute on function ops.fn_convert_production_enquiry(uuid,uuid),
  ops.fn_production_project_transition(uuid,ops.production_project_status,text),
  ops.fn_set_production_portfolio_copy(uuid,text,text),ops.fn_record_production_consent(uuid,text),
  ops.fn_publish_production_project(uuid),core.fn_public_production_portfolio() from public;
grant execute on function ops.fn_convert_production_enquiry(uuid,uuid),
  ops.fn_production_project_transition(uuid,ops.production_project_status,text),
  ops.fn_set_production_portfolio_copy(uuid,text,text),ops.fn_record_production_consent(uuid,text),
  ops.fn_publish_production_project(uuid) to authenticated,service_role;
grant execute on function core.fn_public_production_portfolio() to anon,authenticated,service_role;

create or replace function ops.tg_production_won_project() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.status='won' and old.status is distinct from new.status
    and new.business_unit_id=(select id from core.business_units where slug='productions') then
    perform ops.fn_convert_production_enquiry(new.id,new.id);
  end if;
  return new;
end $$;
create trigger production_won_project after update of status on crm.enquiries
  for each row execute function ops.tg_production_won_project();
