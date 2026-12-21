begin;
select plan(18);

select tests.remember('ed', tests.create_user('ed23@example.test', 'Editor'));
select tests.grant_role(tests.id('ed'), 'content_editor');
select tests.remember('pub', tests.create_user('pub23@example.test', 'Publisher'));
select tests.grant_role(tests.id('pub'), 'publisher');
select tests.remember('cc', tests.create_user('cc23@example.test', 'Clean'));
select tests.grant_role(tests.id('cc'), 'unit_manager', 'crystal-clean');

-- Cards: editors draft text and prices; only a publisher puts them live, and is recorded as the price approver.
select tests.act_as(tests.id('ed'), 'aal1');
select lives_ok($$select cms.fn_save_block('service.speaking', '{"name":"Speaking","line":"Keynotes that move a room.","points":["Conferences"],"cta_label":"Request Thelma"}', 'from', 50000000)$$, 'editor drafts a card with a price');
select throws_ok($$select cms.fn_save_block('service.speaking', '{"name":"x","script":"<b>"}', 'quote', null)$$, 'P0001', null, 'unknown fields are refused');
select throws_ok($$select cms.fn_save_block('service.speaking', '{"name":"x"}', 'from', null)$$, 'P0001', null, 'a price mode needs an amount');
select throws_ok($$select cms.fn_publish_block('service.speaking')$$, '42501', null, 'denied: an editor cannot publish a price');
select tests.reset_role();
select tests.act_as_anon();
select is((select count(*)::int from cms.fn_public_blocks() where key = 'service.speaking'), 0, 'nothing public before publishing');
select tests.reset_role();
select tests.act_as(tests.id('pub'), 'aal1');
select lives_ok($$select cms.fn_publish_block('service.speaking')$$, 'publisher publishes');
select tests.reset_role();
select is((select price_approved_by from cms.site_blocks where key = 'service.speaking'), tests.id('pub'), 'price approver recorded');
select is((select count(*)::int from audit.log where action = 'site_block.price_approved'), 1, 'price approval audited');
select tests.act_as_anon();
select is((select price_kobo from cms.fn_public_blocks() where key = 'service.speaking'), 50000000::bigint, 'public sees the approved price');
select throws_ok('select count(*) from cms.site_blocks', '42501', null, 'denied: anon cannot read drafts');
select tests.reset_role();
select tests.act_as(tests.id('cc'), 'aal1');
select throws_ok($$select cms.fn_save_block('service.speaking', '{"name":"Hacked"}', 'quote', null)$$, '42501', null, 'denied: other staff cannot edit cards');
select tests.reset_role();

-- Policies: versions on each publish.
select tests.act_as(tests.id('ed'), 'aal1');
select lives_ok(format($$select cms.fn_save_policy('privacy', 'Privacy notice', %L)$$, repeat('We keep your data safe. ', 12)), 'editor drafts the privacy notice');
select throws_ok($$select cms.fn_publish_policy('privacy')$$, '42501', null, 'denied: an editor cannot publish a policy');
select tests.reset_role();
select tests.act_as(tests.id('pub'), 'aal1');
select is(cms.fn_publish_policy('privacy'), 1, 'version 1 published');
select throws_ok($$select cms.fn_publish_policy('privacy')$$, 'P0001', null, 'no empty new version');
select tests.reset_role();
select tests.act_as_anon();
select is((select version from cms.fn_public_policies() where slug = 'privacy'), 1, 'public reads the published version');
select tests.reset_role();

-- Banner: publisher only, one at a time.
select tests.act_as(tests.id('pub'), 'aal1');
select lives_ok($$select cms.fn_save_announcement('Tickets are open', '/herhaven/conference', 'Get tickets', now() - interval '1 minute', now() + interval '1 day')$$, 'banner saved');
select tests.reset_role();
select tests.act_as_anon();
select is((select message from cms.fn_public_announcement()), 'Tickets are open', 'banner shows');
select tests.reset_role();

select * from finish();
rollback;
