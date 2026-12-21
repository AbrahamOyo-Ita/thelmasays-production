-- ENG-104: each project milestone issues its own invoice and Lagos due date.
create policy production_project_finance_read on ops.production_projects for select to authenticated using (
  core.auth_has_permission('finance.invoice.write',business_unit_id));
create table ops.production_milestones (
  id uuid primary key default core.uuid_v7(),
  project_id uuid not null references ops.production_projects(id),
  invoice_id uuid not null unique references fin.invoices(id),
  name text not null check (char_length(name) between 2 and 200),
  amount_kobo bigint not null check (amount_kobo between 1 and 100000000000),
  due_date date not null,
  idempotency_key uuid not null unique,
  created_at timestamptz not null default now(),
  created_by uuid references auth.users(id)
);
create index production_milestones_project_idx on ops.production_milestones(project_id,due_date);
alter table ops.production_milestones enable row level security;
revoke all on ops.production_milestones from public,anon,authenticated;
grant select on ops.production_milestones to authenticated;
grant all on ops.production_milestones to service_role;
create policy production_milestones_staff_read on ops.production_milestones for select to authenticated using (
  exists(select 1 from ops.production_projects p where p.id=project_id
    and (core.auth_has_permission('booking.read',p.business_unit_id)
      or core.auth_has_permission('finance.invoice.write',p.business_unit_id))));

create or replace function ops.fn_create_production_milestone(p_project uuid,p_name text,
  p_amount_kobo bigint,p_due_date date,p_key uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare p ops.production_projects; b ops.bookings; q ops.quotes;
  v_id uuid; v_invoice uuid; v_allocated bigint; v_due_at timestamptz;
begin
  if p_key is null then perform core.raise_error('VALIDATION_FAILED','A request key is required.'); end if;
  perform pg_advisory_xact_lock(hashtextextended('idem:production-milestone:'||p_key::text,0));
  select id into v_id from ops.production_milestones where idempotency_key=p_key;
  if v_id is not null then
    if not exists(select 1 from ops.production_milestones where id=v_id and project_id=p_project
      and name=trim(p_name) and amount_kobo=p_amount_kobo and due_date=p_due_date) then
      perform core.raise_error('IDEMPOTENCY_CONFLICT','This key belongs to another milestone.');
    end if;
    return v_id;
  end if;
  select * into p from ops.production_projects where id=p_project for update;
  if p.id is null then perform core.raise_error('NOT_FOUND','Project not found.'); end if;
  perform core.require_permission('finance.invoice.write',p.business_unit_id);
  select * into b from ops.bookings where enquiry_id=p.enquiry_id and kind='production' for update;
  select * into q from ops.quotes where booking_id=b.id and status='accepted';
  if p.status<>'active' or b.id is null or q.id is null or b.order_id is null then
    perform core.raise_error('INVALID_TRANSITION','Accept the project quote before issuing milestones.');
  end if;
  if char_length(trim(coalesce(p_name,''))) not between 2 and 200
    or p_amount_kobo not between 1 and 100000000000
    or p_due_date <= (now() at time zone 'Africa/Lagos')::date then
    perform core.raise_error('VALIDATION_FAILED','Check the milestone amount and due date.');
  end if;
  select coalesce(sum(amount_kobo),0)::bigint into v_allocated from ops.production_milestones where project_id=p.id;
  if v_allocated+p_amount_kobo+coalesce(q.deposit_kobo,0)>q.total_kobo then
    perform core.raise_error('VALIDATION_FAILED','Milestones would exceed the accepted quote total.');
  end if;
  v_due_at:=((p_due_date+1)::timestamp at time zone 'Africa/Lagos')-interval '1 second';
  v_invoice:=fin.fn_issue_invoice(b.order_id,'instalment',p_amount_kobo,v_due_at);
  insert into ops.production_milestones(project_id,invoice_id,name,amount_kobo,due_date,idempotency_key,created_by)
    values(p.id,v_invoice,trim(p_name),p_amount_kobo,p_due_date,p_key,auth.uid()) returning id into v_id;
  perform core.fn_emit_event('production.milestone_invoiced','project',p.id,p.business_unit_id,
    jsonb_build_object('milestone_id',v_id,'invoice_id',v_invoice,'due_date',p_due_date));
  return v_id;
end $$;
revoke execute on function ops.fn_create_production_milestone(uuid,text,bigint,date,uuid) from public;
grant execute on function ops.fn_create_production_milestone(uuid,text,bigint,date,uuid) to authenticated,service_role;
