begin;
select plan(12);

select has_table('core', 'rate_limit_hits', 'rate limit counts live in core');
select ok((select relrowsecurity from pg_class where oid = 'core.rate_limit_hits'::regclass), 'RLS is on for rate limit counts');

-- Allowed: the service role counts and is told when a bucket is over its limit.
select tests.act_as_service();
select ok(core.fn_rate_limit_hit(repeat('a', 64), 600, 2), 'first request in the window is allowed');
select ok(core.fn_rate_limit_hit(repeat('a', 64), 600, 2), 'second request is still within the limit');
select ok(not core.fn_rate_limit_hit(repeat('a', 64), 600, 2), 'third request is over the limit');
select ok(core.fn_rate_limit_hit(repeat('b', 64), 600, 2), 'another bucket has its own count');
select throws_ok($$select core.fn_rate_limit_hit('203.0.113.7', 600, 2)$$, 'P0001', 'VALIDATION_FAILED',
  'a raw address is refused: only hashed buckets are stored');
select throws_ok($$select core.fn_rate_limit_hit(repeat('c', 64), 0, 2)$$, 'P0001', 'VALIDATION_FAILED',
  'a zero-length window is refused');
select throws_ok('select count(*) from core.rate_limit_hits', '42501', null, 'even the service role cannot read counts directly');
select tests.reset_role();

-- Denied: anonymous visitors and signed-in users cannot count, read or wipe the table.
select tests.act_as_anon();
select throws_ok($$select core.fn_rate_limit_hit(repeat('d', 64), 600, 2)$$, '42501', null, 'anon cannot call the counter');
select throws_ok('delete from core.rate_limit_hits', '42501', null, 'anon cannot reset counts');
select tests.reset_role();

select tests.act_as('11111111-1111-4111-8111-111111111111');
select throws_ok($$select core.fn_rate_limit_hit(repeat('e', 64), 600, 2)$$, '42501', null, 'signed-in users cannot call the counter');
select tests.reset_role();

select * from finish();
rollback;
