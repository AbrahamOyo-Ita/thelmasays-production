begin;
select plan(6);
select tests.remember('coach', tests.create_user('engagement-coach@example.test','Coach'));
select tests.remember('manager', tests.create_user('engagement-manager@example.test','Manager'));
select tests.grant_role(tests.id('coach'),'unit_manager','coaching');
select tests.grant_role(tests.id('manager'),'unit_manager','compere');
select tests.act_as_service();
select tests.remember('enquiry',(select enquiry_id from crm.fn_intake_enquiry('compere','event','web_form',
  'Event organiser','engagement-client@example.test',null)));
insert into ops.bookings(reference,kind,enquiry_id,business_unit_id,customer_id,status,
  scheduled_start_at,scheduled_end_at)
  select e.reference,'engagement',e.id,e.business_unit_id,e.customer_id,'completed',
    '2027-04-01 10:00+01','2027-04-01 12:00+01' from crm.enquiries e where e.id=tests.id('enquiry');
select tests.remember('booking',(select id from ops.bookings where enquiry_id=tests.id('enquiry')));
select ops.fn_save_engagement_delivery(tests.id('booking'),'Contact Person','+2348012345678',
  'Formal','2027-04-01 09:00+01');
select throws_ok(format('select ops.fn_publish_engagement(%L)',tests.id('booking')),
  'P0001','VALIDATION_FAILED','publishing requires organiser consent');
select tests.reset_role();
select tests.act_as_anon();
select throws_ok('select * from ops.engagement_delivery','42501',null,'anonymous users cannot read delivery contacts');
select is((select count(*)::int from core.fn_public_engagement_portfolio()),0,
  'unapproved engagement is absent from public portfolio');
select tests.reset_role();
select tests.act_as(tests.id('coach'),'aal2');
select is((select count(*)::int from ops.engagement_delivery),0,'another unit cannot read delivery contacts');
select tests.reset_role();
select tests.act_as(tests.id('manager'),'aal2');
select is((select count(*)::int from ops.engagement_delivery),1,'compere manager can read delivery contacts');
select tests.reset_role();
select tests.act_as_service();
select ops.fn_save_engagement_portfolio(tests.id('booking'),'Awards night','Hosted an awards night',
  'Organiser approved by email');
select ops.fn_publish_engagement(tests.id('booking'));
select tests.reset_role();
select tests.act_as_anon();
select is((select count(*)::int from core.fn_public_engagement_portfolio()),1,
  'consented completed engagement is public');
select tests.reset_role();
select * from finish();
rollback;
