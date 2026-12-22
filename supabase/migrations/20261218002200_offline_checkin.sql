-- Offline check-in (D-043): door phones keep a list of ticket hashes so scanning goes on without signal,
-- then send their admissions when the signal returns. The server stays the judge: the first admission wins.

-- What a door phone keeps: hashes (never tokens), first names and ticket types. No emails, no surnames, no money.
create or replace function evt.fn_checkin_manifest(p_event uuid, p_since timestamptz default null)
returns table (ticket_id uuid, token_hash text, first_name text, ticket_type text, status evt.ticket_status, used_at timestamptz, changed_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
declare
  e evt.events;
begin
  select * into e from evt.events where id = p_event;
  if not found or auth.uid() is null or not evt.can_check_in(e.business_unit_id) then perform core.raise_error('FORBIDDEN'); end if;
  return query
    select t.id, encode(t.token_hash, 'hex'), split_part(a.full_name, ' ', 1), tt.name, t.status, t.used_at,
      greatest(t.issued_at, t.used_at, (select max(h.created_at) from evt.ticket_status_history h where h.ticket_id = t.id))
    from evt.tickets t join evt.event_attendees a on a.id = t.attendee_id join evt.ticket_types tt on tt.id = t.ticket_type_id
    where t.event_id = e.id and t.token_hash is not null
      and (p_since is null or greatest(t.issued_at, t.used_at, (select max(h.created_at) from evt.ticket_status_history h where h.ticket_id = t.id)) > p_since
           or t.status in ('cancelled', 'refunded'));
end $$;

-- A scan made offline. The admission time is when the phone scanned (kept within the last 24 hours, never in the future).
-- If another phone admitted the ticket first, this one reports already_used and the clash is audited for the event manager.
create or replace function evt.fn_check_in_offline(p_event uuid, p_ticket uuid, p_scanned_at timestamptz, p_device text)
returns table (result text, used_at timestamptz)
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare
  e evt.events;
  t evt.tickets;
  v_at timestamptz := least(greatest(coalesce(p_scanned_at, now()), now() - interval '24 hours'), now());
begin
  select * into e from evt.events where id = p_event;
  if not found then perform core.raise_error('NOT_FOUND', 'Event not found.'); end if;
  if auth.uid() is null or not evt.can_check_in(e.business_unit_id) then perform core.raise_error('FORBIDDEN'); end if;
  update evt.tickets x set status = 'used', used_at = v_at, used_by = auth.uid()
  where x.id = p_ticket and x.event_id = e.id and x.status = 'valid'
  returning x.* into t;
  if found then
    insert into evt.ticket_status_history (ticket_id, from_status, to_status, actor_id) values (t.id, 'valid', 'used', auth.uid());
    perform core.fn_emit_event('events.ticket.used', 'ticket', t.id, t.business_unit_id, jsonb_build_object('order_id', t.order_id, 'event_id', t.event_id, 'offline', true));
    return query select 'admitted'::text, v_at;
    return;
  end if;
  select * into t from evt.tickets x where x.id = p_ticket and x.event_id = e.id;
  if found and t.status = 'used' then
    if t.used_by is distinct from auth.uid() or abs(extract(epoch from (t.used_at - v_at))) > 5 then
      perform audit.fn_log('ticket.double_admission', 'ticket', t.id, t.business_unit_id,
        jsonb_build_object('first_at', t.used_at, 'second_at', v_at, 'device', left(coalesce(p_device, ''), 40)));
    end if;
    return query select 'already_used'::text, t.used_at;
    return;
  end if;
  -- Cancelled after the phone's list was made: the person got in, so record it for the manager.
  if found then
    perform audit.fn_log('ticket.admitted_while_cancelled', 'ticket', t.id, t.business_unit_id, jsonb_build_object('at', v_at, 'status', t.status));
  end if;
  return query select 'not_valid'::text, null::timestamptz;
end $$;

revoke execute on function evt.fn_checkin_manifest(uuid, timestamptz), evt.fn_check_in_offline(uuid, uuid, timestamptz, text) from public;
grant execute on function evt.fn_checkin_manifest(uuid, timestamptz), evt.fn_check_in_offline(uuid, uuid, timestamptz, text) to authenticated;
