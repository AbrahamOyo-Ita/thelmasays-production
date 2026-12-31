-- D-081: Netlify runs the Next.js proxy on Deno at the edge, which cannot open a Postgres connection. The proxy counts
-- public form submissions through the Supabase Data API instead, which exposes only the public schema. This wrapper
-- forwards to core.fn_rate_limit_hit (D-060) and is callable by the service role only: anon and signed-in users are
-- refused, exactly as for the core function.
create or replace function public.rate_limit_hit(p_bucket text, p_window_seconds integer, p_max integer)
returns boolean language sql security invoker set search_path = '' as $$
  select core.fn_rate_limit_hit(p_bucket, p_window_seconds, p_max);
$$;

comment on function public.rate_limit_hit(text, integer, integer) is
  'D-081: Data API entry to core.fn_rate_limit_hit for the edge proxy. Service role only.';

revoke execute on function public.rate_limit_hit(text, integer, integer) from public, anon, authenticated;
grant execute on function public.rate_limit_hit(text, integer, integer) to service_role;
