begin;
select plan(6);
select tests.remember('coach',tests.create_user('production-coach@example.test','Coach'));
select tests.grant_role(tests.id('coach'),'unit_manager','coaching');
select tests.act_as_service();
select tests.remember('enquiry',(select enquiry_id from crm.fn_intake_enquiry('productions','film','web_form',
  'Project client','production-client@example.test',null)));
select ops.fn_record_production_brief(tests.id('enquiry'),
  '{"service":"film","summary":"Create a short event film","deliverables":"One final film","deadline":"2027-06-01","budgetRange":"To discuss","referenceLinks":[]}'::jsonb);
select crm.fn_enquiry_transition(tests.id('enquiry'),'won');
select tests.remember('project',(select id from ops.production_projects where enquiry_id=tests.id('enquiry')));
select throws_ok(format('select ops.fn_publish_production_project(%L)',tests.id('project')),
  'P0001','VALIDATION_FAILED','publishing requires client consent');
select tests.reset_role();
select tests.act_as_anon();
select throws_ok('select * from ops.production_projects','42501',null,'anonymous users cannot read projects');
select is((select count(*)::int from core.fn_public_production_portfolio()),0,
  'unapproved project is absent from public portfolio');
select tests.reset_role();
select tests.act_as(tests.id('coach'),'aal2');
select is((select count(*)::int from ops.production_projects),0,'another unit cannot read project');
select tests.reset_role();
select tests.act_as_service();
select is((select count(*)::int from ops.production_projects where id=tests.id('project')),1,
  'Won brief created exactly one project');
select ops.fn_production_project_transition(tests.id('project'),'completed','Delivered');
select ops.fn_set_production_portfolio_copy(tests.id('project'),'Event film','A finished event film');
select ops.fn_record_production_consent(tests.id('project'),'Client approved by email');
select ops.fn_publish_production_project(tests.id('project'));
select tests.reset_role();
select tests.act_as_anon();
select is((select count(*)::int from core.fn_public_production_portfolio()),1,
  'consented completed project is public');
select tests.reset_role();
select * from finish();
rollback;
