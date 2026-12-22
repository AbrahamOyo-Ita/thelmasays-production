-- COA-010: notify the shared notification router whenever reminder times change.
create or replace function ops.tg_coaching_reminder_events() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_unit uuid;
begin
  select business_unit_id into v_unit from ops.bookings where id=new.booking_id;
  if tg_op='UPDATE' then
    if old.reminder_24_at is not distinct from new.reminder_24_at and
      old.reminder_1_at is not distinct from new.reminder_1_at then return new; end if;
    perform core.fn_emit_event('coaching.reminders_cancelled','booking',new.booking_id,v_unit,
      jsonb_build_object('booking_id',new.booking_id,'reminder_24_at',old.reminder_24_at,
        'reminder_1_at',old.reminder_1_at));
  end if;
  if tg_op='INSERT' or tg_op='UPDATE' then
    perform core.fn_emit_event('coaching.reminders_scheduled','booking',new.booking_id,v_unit,
      jsonb_build_object('booking_id',new.booking_id,'reminder_24_at',new.reminder_24_at,
        'reminder_1_at',new.reminder_1_at));
  end if;
  return new;
end $$;
create trigger coaching_reminder_events after insert or update of reminder_24_at,reminder_1_at
  on ops.coaching_booking_details for each row execute function ops.tg_coaching_reminder_events();
