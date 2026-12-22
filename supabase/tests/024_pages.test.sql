begin;
select plan(14);

select tests.remember('ed', tests.create_user('ed24@example.test', 'Editor'));
select tests.grant_role(tests.id('ed'), 'content_editor');
select tests.remember('pub', tests.create_user('pub24@example.test', 'Publisher'));
select tests.grant_role(tests.id('pub'), 'publisher');
select tests.remember('cc', tests.create_user('cc24@example.test', 'Clean'));
select tests.grant_role(tests.id('cc'), 'unit_manager', 'crystal-clean');

select tests.act_as(tests.id('ed'), 'aal1');
select tests.remember('pg', cms.fn_save_page(null, 'partners', 'Partner with us', '', '', '[{"type":"hero","title":"Partner with us"}]'));
select isnt(tests.id('pg'), null, 'editor creates a draft page');
select throws_ok($$select cms.fn_save_page(null, 'about', 'About', '', '', '[]')$$, 'P0001', null, 'reserved addresses are refused');
select throws_ok($$select cms.fn_save_page(null, 'bad-page', 'Bad', '', '', '[{"type":"script"}]')$$, 'P0001', null, 'unknown block types are refused');
select throws_ok(format($$select cms.fn_page_transition(%L, 'published')$$, tests.id('pg')), '42501', null, 'denied: an editor cannot publish');
select tests.reset_role();

select tests.act_as_anon();
select is(cms.fn_public_page('partners'), null, 'draft is not public');
select throws_ok('select count(*) from cms.pages', '42501', null, 'denied: anon cannot read drafts');
select tests.reset_role();

select tests.act_as(tests.id('pub'), 'aal1');
select is(cms.fn_page_transition(tests.id('pg'), 'published'), 1, 'publisher publishes version 1');
select tests.reset_role();
select tests.act_as(tests.id('ed'), 'aal1');
select lives_ok(format($$select cms.fn_save_page(%L, 'partners', 'Partner with Thelma', '', '', '[{"type":"hero","title":"Changed"}]')$$, tests.id('pg')), 'editor edits the draft of a live page');
select throws_ok(format($$select cms.fn_save_page(%L, 'partners-2', 'Partner', '', '', '[]')$$, tests.id('pg')), 'P0001', null, 'a live page keeps its address');
select tests.reset_role();
select tests.act_as_anon();
select is(cms.fn_public_page('partners') #>> '{blocks,0,title}', 'Partner with us', 'live page keeps the published snapshot');
select tests.reset_role();

select tests.act_as(tests.id('cc'), 'aal1');
select throws_ok(format($$select cms.fn_save_page(%L, 'partners', 'x', '', '', '[]')$$, tests.id('pg')), '42501', null, 'denied: other staff cannot edit pages');
select tests.reset_role();

select tests.act_as(tests.id('pub'), 'aal1');
select is(cms.fn_page_transition(tests.id('pg'), 'published'), 2, 'publishing changes makes version 2');
select lives_ok(format($$select cms.fn_page_transition(%L, 'draft')$$, tests.id('pg')), 'unpublish');
select tests.reset_role();
select is((select count(*)::int from cms.page_status_history where page_id = tests.id('pg')), 4, 'every status change has history');

select * from finish();
rollback;
