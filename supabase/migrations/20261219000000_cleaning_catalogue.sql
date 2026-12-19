-- CLN-003/006: managers configure Crystal Clean service areas, quote lines and deposit rules.
-- No prices or cancellation fees are seeded.

create type ops.deposit_mode as enum ('none', 'percentage', 'fixed');
create type ops.catalogue_kind as enum ('service', 'extra', 'transport');

create table ops.cleaning_services (
  business_unit_id uuid not null references core.business_units(id),
  service_key text not null check (service_key ~ '^[a-z0-9_]+$'),
  name text not null check (char_length(name) between 2 and 100),
  deposit_mode ops.deposit_mode not null default 'percentage',
  deposit_percent integer not null default 50 check (deposit_percent between 0 and 100),
  deposit_fixed_kobo bigint check (deposit_fixed_kobo >= 0),
  quote_valid_days integer not null default 7 check (quote_valid_days between 1 and 90),
  active boolean not null default true,
  currency char(3) not null default 'NGN' check (currency ~ '^[A-Z]{3}$'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references auth.users(id),
  primary key (business_unit_id, service_key),
  check (deposit_mode <> 'fixed' or deposit_fixed_kobo is not null)
);
create trigger cleaning_services_updated before update on ops.cleaning_services
  for each row execute function core.tg_set_updated_at();

create table ops.service_areas (
  id uuid primary key default core.uuid_v7(),
  business_unit_id uuid not null references core.business_units(id),
  city text not null check (char_length(city) between 2 and 80),
  area text not null check (char_length(area) between 2 and 80),
  active boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references auth.users(id)
);
create unique index service_areas_unit_city_area_uq on ops.service_areas
  (business_unit_id, lower(city), lower(area));
create trigger service_areas_updated before update on ops.service_areas
  for each row execute function core.tg_set_updated_at();

create table ops.cleaning_catalogue (
  id uuid primary key default core.uuid_v7(),
  business_unit_id uuid not null references core.business_units(id),
  kind ops.catalogue_kind not null,
  name text not null check (char_length(name) between 2 and 120),
  unit_price_kobo bigint check (unit_price_kobo is null or unit_price_kobo >= 0),
  currency char(3) not null default 'NGN' check (currency ~ '^[A-Z]{3}$'),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references auth.users(id)
);
create trigger cleaning_catalogue_updated before update on ops.cleaning_catalogue
  for each row execute function core.tg_set_updated_at();

insert into ops.cleaning_services (business_unit_id, service_key, name)
select u.id, x.key, x.name from core.business_units u
cross join (values ('residential','Residential'), ('deep','Deep clean'), ('office','Office'),
  ('post_construction','Post-construction')) x(key,name)
where u.slug = 'crystal-clean';

alter table ops.cleaning_services enable row level security;
alter table ops.service_areas enable row level security;
alter table ops.cleaning_catalogue enable row level security;
revoke all on ops.cleaning_services, ops.service_areas, ops.cleaning_catalogue from public, anon, authenticated;
grant select on ops.cleaning_services, ops.service_areas, ops.cleaning_catalogue to authenticated;
grant all on ops.cleaning_services, ops.service_areas, ops.cleaning_catalogue to service_role;

create policy cleaning_services_staff_read on ops.cleaning_services for select to authenticated
  using (core.auth_has_permission('quote.write', business_unit_id) or core.auth_has_permission('booking.read', business_unit_id));
create policy service_areas_staff_read on ops.service_areas for select to authenticated
  using (core.auth_has_permission('quote.write', business_unit_id) or core.auth_has_permission('booking.read', business_unit_id));
create policy cleaning_catalogue_staff_read on ops.cleaning_catalogue for select to authenticated
  using (core.auth_has_permission('quote.write', business_unit_id));

create or replace function core.fn_public_service_areas(p_unit_slug text)
returns table (city text, area text) language sql stable security definer set search_path = '' as $$
  select a.city, a.area from ops.service_areas a
  join core.business_units u on u.id = a.business_unit_id
  where u.slug = p_unit_slug and u.status = 'active' and a.active
  order by a.sort_order, a.city, a.area
$$;

create or replace function ops.fn_save_service_area(p_id uuid, p_city text, p_area text, p_active boolean)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_unit uuid;
  v_id uuid;
begin
  select id into v_unit from core.business_units where slug = 'crystal-clean';
  perform core.require_permission('quote.write', v_unit);
  if char_length(trim(p_city)) < 2 or char_length(trim(p_area)) < 2 then
    perform core.raise_error('VALIDATION_FAILED', 'Enter a city and area.');
  end if;
  if p_id is null then
    insert into ops.service_areas (business_unit_id, city, area, active, created_by)
    values (v_unit, trim(p_city), trim(p_area), p_active, auth.uid()) returning id into v_id;
  else
    update ops.service_areas set city = trim(p_city), area = trim(p_area), active = p_active
    where id = p_id and business_unit_id = v_unit returning id into v_id;
    if v_id is null then perform core.raise_error('NOT_FOUND', 'Area not found.'); end if;
  end if;
  perform audit.fn_log('cleaning.area_saved', 'service_area', v_id, v_unit, jsonb_build_object('active', p_active));
  return v_id;
end $$;

create or replace function ops.fn_save_cleaning_service(p_service_key text, p_mode ops.deposit_mode,
  p_percent integer, p_fixed_kobo bigint, p_valid_days integer)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_unit uuid;
begin
  select id into v_unit from core.business_units where slug = 'crystal-clean';
  perform core.require_permission('quote.write', v_unit);
  update ops.cleaning_services set deposit_mode = p_mode, deposit_percent = p_percent,
    deposit_fixed_kobo = p_fixed_kobo, quote_valid_days = p_valid_days
  where business_unit_id = v_unit and service_key = p_service_key;
  if not found then perform core.raise_error('NOT_FOUND', 'Service not found.'); end if;
  perform audit.fn_log('cleaning.service_saved', 'cleaning_service', v_unit, v_unit,
    jsonb_build_object('service_key', p_service_key, 'deposit_mode', p_mode));
end $$;

create or replace function ops.fn_save_catalogue_item(p_id uuid, p_kind ops.catalogue_kind, p_name text,
  p_price_kobo bigint, p_active boolean)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_unit uuid;
  v_id uuid;
begin
  select id into v_unit from core.business_units where slug = 'crystal-clean';
  perform core.require_permission('quote.write', v_unit);
  if p_price_kobo < 0 or char_length(trim(p_name)) < 2 then
    perform core.raise_error('VALIDATION_FAILED', 'Check the item name and price.');
  end if;
  if p_id is null then
    insert into ops.cleaning_catalogue (business_unit_id, kind, name, unit_price_kobo, active, created_by)
    values (v_unit, p_kind, trim(p_name), p_price_kobo, p_active, auth.uid()) returning id into v_id;
  else
    update ops.cleaning_catalogue set kind = p_kind, name = trim(p_name), unit_price_kobo = p_price_kobo, active = p_active
    where id = p_id and business_unit_id = v_unit returning id into v_id;
    if v_id is null then perform core.raise_error('NOT_FOUND', 'Item not found.'); end if;
  end if;
  perform audit.fn_log('cleaning.catalogue_saved', 'catalogue_item', v_id, v_unit, jsonb_build_object('kind', p_kind));
  return v_id;
end $$;

revoke execute on function core.fn_public_service_areas(text), ops.fn_save_service_area(uuid,text,text,boolean),
  ops.fn_save_cleaning_service(text,ops.deposit_mode,integer,bigint,integer),
  ops.fn_save_catalogue_item(uuid,ops.catalogue_kind,text,bigint,boolean) from public;
grant execute on function core.fn_public_service_areas(text) to anon, authenticated, service_role;
grant execute on function ops.fn_save_service_area(uuid,text,text,boolean),
  ops.fn_save_cleaning_service(text,ops.deposit_mode,integer,bigint,integer),
  ops.fn_save_catalogue_item(uuid,ops.catalogue_kind,text,bigint,boolean) to authenticated, service_role;
