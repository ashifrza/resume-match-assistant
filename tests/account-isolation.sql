\set ON_ERROR_STOP on
-- Run with psql on an empty, disposable PostgreSQL database only.
-- The mock auth schema deliberately fails to install if one already exists.
begin;
create schema auth;
create role anon;
create role authenticated;
create role service_role bypassrls;
create table auth.users (id uuid primary key);
create function auth.uid() returns uuid language sql stable as $$
  select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
$$;
grant usage on schema auth to anon, authenticated, service_role;

\ir ../supabase/migrations/20261027000000_create_resume_analyses.sql
\ir ../supabase/migrations/20261028000000_add_monthly_analysis_quota.sql
\ir ../supabase/migrations/20261029000000_add_subscription_foundation.sql
\ir ../supabase/migrations/20261204000000_add_plan_aware_analysis_quota.sql
\ir ../supabase/migrations/20261208000000_add_report_version_tracking.sql
\ir ../supabase/migrations/20261214000000_add_request_limits.sql
\ir ../supabase/migrations/20261216000000_add_razorpay_test_subscriptions.sql

set local plpgsql.check_asserts = on;
do $$
declare
  relation regclass;
  client text;
begin
  foreach relation in array array['public.resume_analyses', 'public.analysis_usage',
    'public.account_subscriptions', 'public.request_windows']::regclass[] loop
    assert (select relrowsecurity from pg_class where oid = relation), 'RLS disabled on ' || relation;
    assert not has_table_privilege('anon', relation, 'SELECT,INSERT,UPDATE,DELETE,TRUNCATE'), 'anonymous access to ' || relation;
  end loop;
  foreach client in array array['anon', 'authenticated'] loop
    assert not has_table_privilege(client, 'public.request_windows', 'SELECT,INSERT,UPDATE,DELETE,TRUNCATE');
    assert not has_function_privilege(client, 'public.take_request_slot(text,integer,integer)', 'EXECUTE');
    assert not has_function_privilege(client, 'public.validate_resume_analysis_source()', 'EXECUTE');
  end loop;
  assert has_function_privilege('service_role', 'public.take_request_slot(text,integer,integer)', 'EXECUTE');
  assert not has_function_privilege('anon', 'public.get_analysis_usage()', 'EXECUTE');
  assert not has_function_privilege('anon', 'public.consume_analysis_quota()', 'EXECUTE');
  assert not has_table_privilege('authenticated', 'public.resume_analyses', 'UPDATE,TRUNCATE');
  assert not has_table_privilege('authenticated', 'public.analysis_usage', 'SELECT,INSERT,UPDATE,DELETE,TRUNCATE');
  assert not has_table_privilege('authenticated', 'public.account_subscriptions', 'INSERT,UPDATE,DELETE,TRUNCATE');
end $$;
\echo PASS RLS, table grants and function grants

insert into auth.users values ('aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa'), ('bbbbbbbb-bbbb-4bbb-bbbb-bbbbbbbbbbbb');
insert into public.account_subscriptions (user_id, plan_key, status)
values ('aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa', 'pro', 'active');

set local role authenticated;
set local request.jwt.claim.sub = 'aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa';
insert into public.resume_analyses (id, role_title, resume_text, job_description)
values ('11111111-1111-4111-8111-111111111111', 'Role A', 'Resume A', 'Job A');
do $$
begin
  assert (select count(*) = 1 from public.account_subscriptions where user_id = auth.uid());
  assert (select allowed and analyses_used = 1 and quota_limit = 50 from public.consume_analysis_quota());
end $$;

set local request.jwt.claim.sub = 'bbbbbbbb-bbbb-4bbb-bbbb-bbbbbbbbbbbb';
do $$
declare
  other_report uuid := '11111111-1111-4111-8111-111111111111';
  own_report uuid;
  revision uuid;
begin
  assert not exists (select from public.account_subscriptions);
  assert not exists (select from public.resume_analyses);
  delete from public.resume_analyses where id = other_report;
  assert not found, 'Deleted another account report';
  begin
    insert into public.resume_analyses (user_id, role_title, resume_text, job_description)
      values ('aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa', 'Role', 'Resume', 'Job');
    raise exception 'Unexpected insert for another account';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.resume_analyses (source_analysis_id, role_title, resume_text, job_description)
      values (other_report, 'Role', 'Resume', 'Job');
    raise exception 'Unexpected cross-account version link';
  exception when raise_exception then
    if sqlerrm <> 'A source report must belong to the same account' then raise; end if;
  end;
  insert into public.resume_analyses (role_title, resume_text, job_description)
    values ('Role B', 'Resume B', 'Job B') returning id into own_report;
  insert into public.resume_analyses (source_analysis_id, role_title, resume_text, job_description)
    values (own_report, 'Revision', 'Resume B', 'Job B') returning id into revision;
  delete from public.resume_analyses where id = own_report;
  assert found;
  assert (select source_analysis_id is null from public.resume_analyses where id = revision);
  for i in 1..5 loop
    assert (select allowed and analyses_used = i and quota_limit = 5 from public.consume_analysis_quota());
  end loop;
  assert (select not allowed and analyses_used = 5 from public.consume_analysis_quota());
end $$;
\echo PASS report ownership, version links and Free quota boundary

reset role;
insert into public.account_subscriptions
  (user_id, provider, provider_subscription_id, provider_price_id, plan_key, status, current_period_ends_at)
values ('bbbbbbbb-bbbb-4bbb-bbbb-bbbbbbbbbbbb', 'razorpay', 'sub_test', 'plan_test', 'pro', 'active', now() + interval '1 month');
set local role authenticated;
do $$
begin
  assert (select count(*) = 1 and bool_and(provider = 'razorpay') from public.account_subscriptions);
  assert (select analyses_used = 5 and quota_limit = 50 from public.get_analysis_usage());
  for i in 6..50 loop
    assert (select allowed and analyses_used = i and quota_limit = 50 from public.consume_analysis_quota());
  end loop;
  assert (select not allowed and analyses_used = 50 from public.consume_analysis_quota());
end $$;
reset role;
update public.account_subscriptions set current_period_ends_at = now() where provider = 'razorpay';
set local role authenticated;
do $$
begin
  assert (select quota_limit = 5 and analyses_used = 50 from public.get_analysis_usage());
  assert (select not allowed and quota_limit = 5 from public.consume_analysis_quota());
end $$;
reset role;
delete from public.account_subscriptions where provider = 'razorpay';
set local role authenticated;
\echo PASS Razorpay upgrade, monthly ceiling, expiration and provider isolation

set local request.jwt.claim.sub = 'aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa';
do $$
begin
  assert (select count(*) = 1 from public.resume_analyses where role_title = 'Role A');
  assert (select analyses_used = 1 and quota_limit = 50 from public.get_analysis_usage());
end $$;
reset role;
delete from auth.users where id = 'aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa';
do $$
begin
  assert not exists (select from public.account_subscriptions);
  assert (select count(*) = 1 and bool_and(user_id = 'bbbbbbbb-bbbb-4bbb-bbbb-bbbbbbbbbbbb') from public.resume_analyses);
  assert (select count(*) = 1 and bool_and(user_id = 'bbbbbbbb-bbbb-4bbb-bbbb-bbbbbbbbbbbb' and analyses_used = 50) from public.analysis_usage);
end $$;
rollback;
\echo PASS isolated Pro usage and account deletion cascades. Rolled back.
