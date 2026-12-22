-- FND-AUD-01: every status change is audited. One trigger per history table, so no transition function can
-- forget, and modules added later only need to add their own trigger (BUILD-PATTERNS.md).

create or replace function audit.tg_status_history() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_target uuid;
  v_unit uuid;
begin
  -- tg_argv: 0 action prefix, 1 target type, 2 target column in the history row, 3 table holding business_unit_id
  v_target := (to_jsonb(new) ->> tg_argv[2])::uuid;
  execute format('select business_unit_id from %s where id = $1', tg_argv[3]) into v_unit using v_target;
  perform audit.fn_log(tg_argv[0] || '.status_changed', tg_argv[1], v_target, v_unit,
    jsonb_build_object('from', to_jsonb(new) ->> 'from_status', 'to', to_jsonb(new) ->> 'to_status'));
  return new;
end $$;

create trigger enquiry_status_audit after insert on crm.enquiry_status_history
  for each row execute function audit.tg_status_history('enquiry', 'enquiry', 'enquiry_id', 'crm.enquiries');
create trigger registration_status_audit after insert on ops.registration_status_history
  for each row execute function audit.tg_status_history('registration', 'registration', 'registration_id', 'ops.registrations');
create trigger cohort_status_audit after insert on ops.cohort_status_history
  for each row execute function audit.tg_status_history('cohort', 'cohort', 'cohort_id', 'ops.cohorts');
create trigger programme_status_audit after insert on ops.programme_status_history
  for each row execute function audit.tg_status_history('programme', 'programme', 'programme_id', 'ops.programmes');
