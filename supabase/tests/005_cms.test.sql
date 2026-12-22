-- WEB-002, WEB-004, WEB-010, WEB-015: editorial states, revisions, media, RLS allowed and denied cases.
begin;
select plan(62);

select tests.remember('owner', tests.create_user('owner@example.test', 'Owner'));
select tests.remember('editor', tests.create_user('editor@example.test', 'Editor'));
select tests.remember('publisher', tests.create_user('publisher@example.test', 'Publisher'));
select tests.remember('field', tests.create_user('field@example.test', 'Field'));
select tests.grant_role(tests.id('owner'), 'owner');
select tests.grant_role(tests.id('editor'), 'content_editor');
select tests.grant_role(tests.id('publisher'), 'publisher');
select tests.grant_role(tests.id('field'), 'field_staff', 'crystal-clean');
select tests.remember('home', (select id from cms.entries where key = 'home'));

-- ---------------------------------------------------------------- seed and structure
select ok((select count(*) from cms.entries where kind = 'page') >= 9, 'every public page has an entry');
select is((select kind from cms.entries where key = 'site'), 'settings', 'site settings entry exists');
select is((select status::text from cms.entries where key = 'home'), 'draft', 'pages start as draft');
select is((select published_revision_id from cms.entries where key = 'home'), null, 'nothing is published at first');

-- No role may write tables directly: everything goes through functions (non-negotiable 4).
select ok(not has_table_privilege('authenticated', 'cms.entries', 'UPDATE'), 'authenticated has no UPDATE on entries');
select ok(not has_column_privilege('authenticated', 'cms.entries', 'status', 'UPDATE'), 'authenticated cannot update status');
select ok(not has_table_privilege('authenticated', 'cms.media', 'UPDATE'), 'authenticated has no UPDATE on media');
select ok(not has_table_privilege('authenticated', 'cms.revisions', 'INSERT'), 'authenticated cannot insert revisions');
select ok(not has_table_privilege('anon', 'cms.entries', 'SELECT'), 'anon cannot select entries');
select ok(not has_table_privilege('anon', 'cms.media', 'SELECT'), 'anon cannot select media');

-- ---------------------------------------------------------------- drafts (WEB-002)
select tests.act_as(tests.id('editor'));
select is(cms.fn_save_draft(tests.id('home'), '{"blocks":[{"type":"rich_text","id":"a","body":"v1"}]}', '{"title":"Home"}', 0), 1,
  'editor saves the first draft (version 1)');
select throws_ok($$ select cms.fn_save_draft(tests.id('home'), '{"blocks":[]}', '{}', 0) $$, 'P0001', 'EDIT_CONFLICT',
  'saving over a newer version is refused');
select ok((select count(*) from cms.entries) >= 10, 'editor can read entries');
select throws_ok($$ select cms.fn_entry_transition(tests.id('home'), 'published') $$, '42501', 'FORBIDDEN',
  'content editor cannot publish');
select throws_ok($$ select cms.fn_entry_transition(tests.id('home'), 'scheduled', now() + interval '1 day') $$, '42501', 'FORBIDDEN',
  'content editor cannot schedule');
select throws_ok($$ select cms.fn_entry_transition(tests.id('home'), 'archived') $$, '42501', 'FORBIDDEN',
  'content editor cannot archive');
select is(cms.fn_entry_transition(tests.id('home'), 'in_review')::text, 'in_review', 'editor submits for review');
select throws_ok($$ select cms.fn_entry_transition(tests.id('home'), 'in_review') $$, 'P0001', 'INVALID_TRANSITION',
  'in_review to in_review is not a transition');
select tests.reset_role();

select is((select count(*)::int from cms.entry_status_history where entry_id = tests.id('home') and to_status = 'in_review'), 1,
  'transition writes a history row');
select is((select count(*)::int from core.domain_events where aggregate_id = tests.id('home') and type = 'content.submitted'), 1,
  'transition writes one domain event');
select ok((select payload ? 'key' and not core.jsonb_has_pii_key(payload) from core.domain_events
  where aggregate_id = tests.id('home') and type = 'content.submitted'), 'event payload carries the key only');

-- ---------------------------------------------------------------- denied roles
select tests.act_as(tests.id('field'));
select is((select count(*)::int from cms.entries), 0, 'field staff cannot read entries');
select is((select count(*)::int from cms.revisions), 0, 'field staff cannot read revisions');
select throws_ok($$ select cms.fn_save_draft(tests.id('home'), '{"blocks":[]}', '{}', 1) $$, '42501', 'FORBIDDEN',
  'field staff cannot save drafts');
select tests.reset_role();

select tests.act_as_anon();
select throws_ok($$ select cms.fn_save_draft(tests.id('home'), '{"blocks":[]}', '{}', 1) $$, '42501', null,
  'anon cannot call save');
select is((select count(*)::int from cms.fn_published('home')), 0, 'anon sees nothing published yet');
select tests.reset_role();

-- ---------------------------------------------------------------- publish and revisions (WEB-004)
select tests.act_as(tests.id('owner'));
select is(cms.fn_entry_transition(tests.id('home'), 'published')::text, 'published', 'owner publishes from review');
select tests.reset_role();
select is((select number from cms.revisions where entry_id = tests.id('home')), 1, 'publish stores revision 1');
select is((select document -> 'blocks' -> 0 ->> 'body' from cms.revisions where entry_id = tests.id('home')), 'v1',
  'revision holds the draft document');
select is((select count(*)::int from audit.log where action = 'content.published' and target_id = tests.id('home')), 1,
  'publish is audited');

select tests.act_as_anon();
select is((select document -> 'blocks' -> 0 ->> 'body' from cms.fn_published('home')), 'v1', 'anon reads the live document');
select tests.reset_role();

-- A new draft moves the entry back to draft while the live revision stays live.
select tests.act_as(tests.id('owner'));
select is(cms.fn_save_draft(tests.id('home'), '{"blocks":[{"type":"rich_text","id":"a","body":"v2"}]}', '{}', 1), 2, 'owner saves v2');
select tests.reset_role();
select is((select status::text from cms.entries where id = tests.id('home')), 'draft', 'editing a published page makes a draft');
select tests.act_as_anon();
select is((select document -> 'blocks' -> 0 ->> 'body' from cms.fn_published('home')), 'v1', 'live page still shows v1');
select tests.reset_role();

select tests.act_as(tests.id('owner'));
select is(cms.fn_entry_transition(tests.id('home'), 'published')::text, 'published', 'owner publishes directly from draft');
select tests.reset_role();
select is((select max(number) from cms.revisions where entry_id = tests.id('home')), 2, 'second publish stores revision 2');

select throws_ok($$ update cms.revisions set document = '{}' $$, '42501', 'REVISIONS_APPEND_ONLY', 'revisions cannot be updated, even by the owner role');
select throws_ok($$ delete from cms.revisions $$, '42501', 'REVISIONS_APPEND_ONLY', 'revisions cannot be deleted');

-- Restore copies into the draft, does not publish.
select tests.act_as(tests.id('editor'));
select is(cms.fn_restore_revision(tests.id('home'), (select id from cms.revisions where entry_id = tests.id('home') and number = 1), 2), 3,
  'editor restores revision 1 into the draft');
select tests.reset_role();
select is((select draft -> 'blocks' -> 0 ->> 'body' from cms.entries where id = tests.id('home')), 'v1', 'draft now holds revision 1');
select tests.act_as_anon();
select is((select document -> 'blocks' -> 0 ->> 'body' from cms.fn_published('home')), 'v2', 'restore does not change the live page');
select tests.reset_role();
select is((select count(*)::int from audit.log where action = 'content.revision_restored'), 1, 'restore is audited');

-- ---------------------------------------------------------------- scheduling
select tests.act_as(tests.id('publisher'));
select throws_ok($$ select cms.fn_entry_transition(tests.id('home'), 'scheduled', now() - interval '1 hour') $$, 'P0001', 'VALIDATION_FAILED',
  'scheduling in the past is refused');
select is(cms.fn_entry_transition(tests.id('home'), 'scheduled', now() + interval '1 hour')::text, 'scheduled', 'publisher schedules');
select tests.reset_role();
select tests.act_as_service();
select is((select count(*)::int from cms.fn_publish_due()), 0, 'scheduler skips entries not yet due');
select tests.reset_role();
update cms.entries set scheduled_for = now() - interval '1 minute' where id = tests.id('home');
select tests.act_as_service();
select is((select array_agg(k) from cms.fn_publish_due() as k), array['home'], 'scheduler publishes due entries');
select tests.reset_role();
select is((select max(number) from cms.revisions where entry_id = tests.id('home')), 3, 'scheduled publish stores revision 3');

-- ---------------------------------------------------------------- media (WEB-010, WEB-015)
select tests.act_as(tests.id('editor'));
select tests.remember('img', cms.fn_create_upload('image', 'Portrait', 'image/jpeg', 2000000, 'uploads/portrait.jpg'));
select throws_ok($$ select cms.fn_create_upload('image', 'Too big', 'image/jpeg', 16000000, 'uploads/big.jpg') $$, 'P0001', 'VALIDATION_FAILED',
  'images over 15 MB are refused');
select throws_ok($$ select cms.fn_create_upload('video', 'Wrong type', 'video/quicktime', 1000, 'uploads/x.mov') $$, 'P0001', 'VALIDATION_FAILED',
  'video types other than MP4 and WebM are refused');
select throws_ok($$ select cms.fn_finish_upload(tests.id('img'), 1200, 1500, null) $$, 'P0001', 'VALIDATION_FAILED',
  'an image needs alt text before it is ready');
select is(cms.fn_finish_upload(tests.id('img'), 1200, 1500, 'Thelma Benson smiling')::text, 'ready', 'image becomes ready with alt text');
select tests.remember('vid', cms.fn_create_embed('youtube', 'RK5SynzkE00', 'https://www.youtube.com/watch?v=RK5SynzkE00', 'Friday Turnup', 'landscape'));
select is((select status::text from cms.media where id = tests.id('vid')), 'ready', 'embeds are ready at once');
select is(cms.fn_save_draft(tests.id('home'), jsonb_build_object('blocks', jsonb_build_array(jsonb_build_object('type', 'media', 'id', 'm', 'media', tests.id('vid')))), '{}', 3), 4,
  'editor places the video in a draft');
select tests.reset_role();

select tests.act_as(tests.id('owner'));
select is(cms.fn_entry_transition(tests.id('home'), 'published')::text, 'published', 'owner publishes the page with the video');
select throws_ok($$ select cms.fn_media_transition(tests.id('vid'), 'archived') $$, 'P0001', 'MEDIA_IN_USE',
  'a video used on a live page cannot be archived');
select is(cms.fn_media_transition(tests.id('img'), 'archived')::text, 'archived', 'unused media can be archived');
select tests.reset_role();

select tests.act_as_anon();
select is((select array_agg(id) from cms.fn_media_for_render(array[tests.id('vid'), tests.id('img')])), array[tests.id('vid')],
  'anon render lookup returns ready media only');
select tests.reset_role();
select is((select count(*)::int from cms.media_status_history where media_id = tests.id('img')), 3, 'media history: pending, ready, archived');

select tests.act_as(tests.id('field'));
select is((select count(*)::int from cms.media), 0, 'field staff cannot read media');
select throws_ok($$ select cms.fn_create_embed('youtube', 'abcdefghijk', 'https://youtu.be/abcdefghijk', 'x', 'landscape') $$, '42501', 'FORBIDDEN',
  'field staff cannot add media');
select tests.reset_role();

-- editor names: staff only, content editors only
select tests.act_as(tests.id('editor'));
select is((select name from cms.fn_editor_names(array[tests.id('owner')])), 'Owner', 'content editors see staff names');
select tests.reset_role();
select tests.act_as(tests.id('field'));
select is((select count(*)::int from cms.fn_editor_names(array[tests.id('owner')])), 0, 'others see no names');
select tests.reset_role();

select * from finish();
rollback;
