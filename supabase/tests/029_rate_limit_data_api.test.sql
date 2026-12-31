begin;
select plan(8);

select has_function('public', 'rate_limit_hit', array['text', 'integer', 'integer'], 'the Data API wrapper exists');
select ok(not (select prosecdef from pg_proc where oid = 'public.rate_limit_hit(text,integer,integer)'::regprocedure),
  'the wrapper runs with the caller''s rights, so it grants nothing the core counter does not');

-- Allowed: the service role counts through the wrapper, into the same buckets as the core counter.
select tests.act_as_service();
select ok(public.rate_limit_hit(repeat('f', 64), 600, 2), 'first request through the wrapper is allowed');
select ok(core.fn_rate_limit_hit(repeat('f', 64), 600, 2), 'the core counter sees the same bucket');
select ok(not public.rate_limit_hit(repeat('f', 64), 600, 2), 'third request is over the limit');
select throws_ok($$select public.rate_limit_hit('203.0.113.7', 600, 2)$$, 'P0001', 'VALIDATION_FAILED',
  'a raw address is still refused');
select tests.reset_role();

-- Denied: anonymous visitors and signed-in users cannot call it through the Data API.
select tests.act_as_anon();
select throws_ok($$select public.rate_limit_hit(repeat('d', 64), 600, 2)$$, '42501', null, 'anon cannot call the wrapper');
select tests.reset_role();

select tests.act_as('11111111-1111-4111-8111-111111111111');
select throws_ok($$select public.rate_limit_hit(repeat('e', 64), 600, 2)$$, '42501', null, 'signed-in users cannot call the wrapper');
select tests.reset_role();

select * from finish();
rollback;
