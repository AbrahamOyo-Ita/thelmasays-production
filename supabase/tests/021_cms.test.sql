begin;
select plan(31);

select tests.remember('ed', tests.create_user('ed21@example.test', 'Content Editor'));
select tests.grant_role(tests.id('ed'), 'content_editor');
select tests.remember('pub', tests.create_user('pub21@example.test', 'Publisher'));
select tests.grant_role(tests.id('pub'), 'publisher');
select tests.remember('cc', tests.create_user('cc21@example.test', 'Clean Manager'));
select tests.grant_role(tests.id('cc'), 'unit_manager', 'crystal-clean');

-- Editors draft.
select tests.act_as(tests.id('ed'), 'aal1');
select tests.remember('a', cms.fn_save_article(null, 'Hiring your first manager', 'first-manager', 'What to look for when you hire your first manager.',
  repeat('Hiring well is the job. ', 10), 'hiring', null, 'articles/0193f3a0-0000-7000-8000-000000000001.webp', 'A desk with notes', '', ''));
select is((select status::text from cms.articles where id = tests.id('a')), 'draft', 'editor creates a draft');
select throws_ok(format('select cms.fn_article_transition(%L, ''published'')', tests.id('a')), '42501', null, 'denied: editor cannot publish');
select lives_ok(format('select cms.fn_article_transition(%L, ''in_review'')', tests.id('a')), 'editor sends for review');
select is((select count(*)::int from cms.articles), 1, 'editor reads articles');
select tests.reset_role();

-- Validation before review.
select tests.act_as(tests.id('ed'), 'aal1');
select tests.remember('b', cms.fn_save_article(null, 'Short note', 'short-note', '', 'Too short.', 'business', null, null, '', '', ''));
select throws_ok(format('select cms.fn_article_transition(%L, ''in_review'')', tests.id('b')), 'P0001', null, 'an empty article cannot go to review');
select throws_ok($$select cms.fn_save_article(null, 'Another', 'first-manager', '', '', 'business', null, null, '', '', '')$$, 'P0001', null, 'slugs are unique');
select throws_ok($$select cms.fn_save_article(null, 'Bad cover', 'bad-cover', '', '', 'business', null, 'articles/0193f3a0-0000-7000-8000-000000000002.webp', '', '', '')$$, '23514', null, 'a cover needs alt text');
select throws_ok($$select cms.fn_save_article(null, 'Bad path', 'bad-path', '', '', 'business', null, '../etc/passwd', 'x x x', '', '')$$, '23514', null, 'cover paths are fixed in shape');
select tests.reset_role();

-- Nobody outside content sees or writes drafts.
select tests.act_as(tests.id('cc'), 'aal1');
select is((select count(*)::int from cms.articles), 0, 'denied: other staff see no drafts');
select throws_ok($$select cms.fn_save_article(null, 'Mine', 'mine-now', '', '', 'business', null, null, '', '', '')$$, '42501', null, 'denied: other staff cannot write');
select tests.reset_role();
select tests.act_as_anon();
select is((select count(*)::int from cms.fn_public_articles()), 0, 'public sees nothing before publish');
select is(cms.fn_public_article('first-manager'), null, 'no public draft');
select throws_ok('select count(*) from cms.articles', '42501', null, 'denied: anon cannot read the table');
select tests.reset_role();

-- Publisher publishes; a revision is stored.
select tests.act_as(tests.id('pub'), 'aal1');
select lives_ok(format('select cms.fn_article_transition(%L, ''published'')', tests.id('a')), 'publisher publishes');
select tests.reset_role();
select is((select count(*)::int from cms.article_revisions where article_id = tests.id('a')), 1, 'publish stores a revision');
select is((select count(*)::int from audit.log where action like 'article.%' and target_id = tests.id('a')), 3, 'status changes audited');
select tests.act_as_anon();
select is((select count(*)::int from cms.fn_public_articles()), 1, 'public lists it');
select is((cms.fn_public_article('first-manager') ->> 'title'), 'Hiring your first manager', 'public reads it');
select tests.reset_role();

-- Live articles: editors cannot change them; publisher edits make a revision and slug changes make a redirect.
select tests.act_as(tests.id('ed'), 'aal1');
select throws_ok(format($$select cms.fn_save_article(%L, 'Changed', 'first-manager', 'What to look for when you hire your first manager.', 'x', 'hiring', null, null, '', '', '')$$, tests.id('a')), '42501', null, 'denied: editor cannot change a live article');
select tests.reset_role();
select tests.act_as(tests.id('pub'), 'aal1');
select lives_ok(format($$select cms.fn_save_article(%L, 'Hiring your first manager well', 'hiring-first-manager', 'What to look for when you hire your first manager.', %L, 'hiring', null, 'articles/0193f3a0-0000-7000-8000-000000000001.webp', 'A desk with notes', '', '')$$, tests.id('a'), repeat('Hiring well is the job. ', 12)), 'publisher edits live');
select tests.reset_role();
select is((select count(*)::int from cms.article_revisions where article_id = tests.id('a')), 2, 'live edit stores a revision');
select is(cms.fn_redirect('/insights/first-manager'), '/insights/hiring-first-manager', 'old address redirects');
select tests.act_as(tests.id('pub'), 'aal1');
select lives_ok(format($$select cms.fn_save_article(%L, 'Hiring your first manager well', 'first-manager', 'What to look for when you hire your first manager.', %L, 'hiring', null, 'articles/0193f3a0-0000-7000-8000-000000000001.webp', 'A desk with notes', '', '')$$, tests.id('a'), repeat('Hiring well is the job. ', 12)), 'slug changed back');
select tests.reset_role();
select is(cms.fn_redirect('/insights/first-manager'), null, 'no redirect loop when the old slug returns');
select is(cms.fn_redirect('/insights/hiring-first-manager'), '/insights/first-manager', 'the middle address points at the live one');

-- Restore a revision.
select tests.act_as(tests.id('pub'), 'aal1');
select lives_ok(format('select cms.fn_restore_revision(%L)', (select id from cms.article_revisions where article_id = tests.id('a') and number = 1)), 'publisher restores revision 1');
select is((select title from cms.articles where id = tests.id('a')), 'Hiring your first manager', 'restored title');
select tests.reset_role();

-- Newsletter: double opt-in and no enumeration.
select tests.act_as_anon();
select throws_ok($$select cms.fn_subscribe('a@b.co', 'insights', 'v1', sha256('x'))$$, '42501', null, 'denied: anon cannot call subscribe directly');
select tests.reset_role();
select tests.act_as_service();
select is(cms.fn_subscribe('Reader@Example.test', 'insights', '2026-12', sha256(convert_to('tok-1', 'UTF8'))), true, 'sign-up sends a confirm email');
select is(cms.fn_confirm_subscription(sha256(convert_to('tok-1', 'UTF8'))), 'confirmed', 'confirm link works');
select is(cms.fn_subscribe('reader@example.test', 'insights', '2026-12', sha256(convert_to('tok-2', 'UTF8'))), false, 'confirmed readers get no second email');
select tests.reset_role();

select * from finish();
rollback;
