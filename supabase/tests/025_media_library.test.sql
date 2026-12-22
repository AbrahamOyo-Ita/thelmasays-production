begin;
select plan(20);

select tests.remember('ed', tests.create_user('media-editor@example.test', 'Media editor'));
select tests.grant_role(tests.id('ed'), 'content_editor');
select tests.remember('pub', tests.create_user('media-publisher@example.test', 'Publisher'));
select tests.grant_role(tests.id('pub'), 'publisher');
select tests.remember('other', tests.create_user('media-other@example.test', 'Other'));
select tests.grant_role(tests.id('other'), 'unit_manager', 'crystal-clean');

select tests.act_as(tests.id('ed'), 'aal1');
select tests.remember('vid', cms.fn_media_embed('youtube', 'RK5SynzkE00', 'https://www.youtube.com/watch?v=RK5SynzkE00', 'Real video', 'landscape'));
select isnt(tests.id('vid'), null, 'editor adds a video');
select is((select count(*)::int from cms.media where id = tests.id('vid')), 1, 'editor reads media library');
select throws_ok(format('update cms.media set title = ''changed'' where id = %L', tests.id('vid')), '42501', null, 'editor cannot update media directly');
select is((select count(*)::int from cms.media_status_history where media_id = tests.id('vid')), 1, 'editor can read status history');
select throws_ok(format('select cms.fn_feature_video(%L, true)', tests.id('vid')), '42501', null, 'editor cannot feature a video');
select tests.reset_role();

select tests.act_as_anon();
select throws_ok('select count(*) from cms.media', '42501', null, 'anon cannot list media or drafts');
select throws_ok('select count(*) from cms.featured_videos', '42501', null, 'anon cannot list featured records directly');
select is(cms.fn_public_media(tests.id('vid'))->>'title', 'Real video', 'anon reads ready media through safe function');
select tests.reset_role();

select tests.act_as(tests.id('other'), 'aal1');
select is((select count(*)::int from cms.media), 0, 'staff without content rights sees no media');
select is((select count(*)::int from cms.media_status_history), 0, 'staff without content rights sees no media history');
select is((select count(*)::int from cms.featured_videos), 0, 'staff without content rights sees no featured records');
select throws_ok($$select cms.fn_media_embed('youtube', 'abcdefghijk', 'https://www.youtube.com/watch?v=abcdefghijk', 'No', 'landscape')$$, '42501', null, 'staff without content rights cannot add media');
select tests.reset_role();

select tests.act_as(tests.id('ed'), 'aal1');
select is(cms.fn_media_transition(tests.id('vid'), 'archived'), 'archived'::cms.media_status, 'editor archives unused media');
select tests.reset_role();
select tests.act_as_anon();
select is(cms.fn_public_media(tests.id('vid')), null, 'archived media disappears from public read');
select tests.reset_role();

select is((select count(*)::int from cms.media_status_history where media_id = tests.id('vid')), 2, 'status history records ready and archived');
select is((select count(*)::int from core.domain_events where aggregate_id = tests.id('vid') and type = 'cms.media.archived'), 1, 'transition emits a domain event');
select is((select count(*)::int from cms.media where id = tests.id('vid') and status = 'archived'), 1, 'archiving retains the record');

select tests.act_as(tests.id('ed'), 'aal1');
select is(cms.fn_media_transition(tests.id('vid'), 'ready'), 'ready'::cms.media_status, 'editor restores archived media');
select tests.reset_role();
select tests.act_as(tests.id('pub'), 'aal1');
select lives_ok(format('select cms.fn_feature_video(%L, true)', tests.id('vid')), 'publisher features a ready video');
select tests.reset_role();
select tests.act_as_anon();
select is((select count(*)::int from cms.fn_featured_video_ids()), 1, 'public gets only featured ready video IDs');
select tests.reset_role();

select * from finish();
rollback;
