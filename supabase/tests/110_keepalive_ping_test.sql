-- Migration 20261219102623: keepalive_ping() lets the daily keep-alive make a
-- successful call as anon without opening any helper or table to anon.
-- (Whether it runs as definer is checked in 120, after 20261230040412.)

begin;
create extension if not exists pgtap with schema extensions;
select plan(4);

select has_function('public', 'keepalive_ping', 'keepalive_ping() exists');
select ok(has_function_privilege('anon', 'public.keepalive_ping()', 'execute'),
  'anon may execute keepalive_ping()');
select ok(not has_function_privilege('anon', 'public.is_admin()', 'execute'),
  'anon still may not execute is_admin()');

set local role anon;
select is(public.keepalive_ping(), true, 'keepalive_ping() returns true as anon');
reset role;

select * from finish();
rollback;
