-- SEC-09: abuse protection for public forms.
-- Counts requests per bucket (a SHA-256 of scope + client address, never the raw address) per fixed window.
-- Only the service role may count; no role can read or change the table directly.

create table core.rate_limit_hits (
  bucket text not null check (bucket ~ '^[0-9a-f]{64}$'),
  window_start timestamptz not null,
  hits integer not null default 0 check (hits >= 0),
  primary key (bucket, window_start)
);
comment on table core.rate_limit_hits is 'SEC-09: request counts per hashed client bucket per window. Rows older than a day are pruned.';

alter table core.rate_limit_hits enable row level security;
revoke all on core.rate_limit_hits from public, anon, authenticated, service_role;
-- No policies on purpose: the table is reached only through core.fn_rate_limit_hit.

/** Records one request and returns true while the bucket is within p_max for the current window. */
create or replace function core.fn_rate_limit_hit(p_bucket text, p_window_seconds integer, p_max integer)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  v_start timestamptz;
  v_hits integer;
begin
  if p_bucket is null or p_bucket !~ '^[0-9a-f]{64}$' then
    perform core.raise_error('VALIDATION_FAILED', 'Rate limit bucket must be a SHA-256 hex digest.');
  end if;
  if p_window_seconds is null or p_window_seconds < 1 or p_window_seconds > 86400 or p_max is null or p_max < 1 then
    perform core.raise_error('VALIDATION_FAILED', 'Rate limit window or maximum is out of range.');
  end if;
  v_start := to_timestamp(floor(extract(epoch from now()) / p_window_seconds) * p_window_seconds);
  insert into core.rate_limit_hits as r (bucket, window_start, hits)
  values (p_bucket, v_start, 1)
  on conflict (bucket, window_start) do update set hits = r.hits + 1
  returning r.hits into v_hits;
  -- Keep the table small without a cron job: about one call in a hundred prunes old windows.
  if random() < 0.01 then
    delete from core.rate_limit_hits where window_start < now() - interval '1 day';
  end if;
  return v_hits <= p_max;
end $$;

revoke execute on function core.fn_rate_limit_hit(text, integer, integer) from public, anon, authenticated;
grant execute on function core.fn_rate_limit_hit(text, integer, integer) to service_role;
