-- Migration 20261219102623: keepalive_ping() lets the daily keep-alive make a
-- successful call as anon without opening any helper or table to anon.

begin;
create extension if not exists pgtap with schema extensions;
select plan(5);

select has_function('public', 'keepalive_ping', 'keepalive_ping() exists');
select ok(has_function_privilege('anon', 'public.keepalive_ping()', 'execute'),
  'anon may execute keepalive_ping()');
select ok(not has_function_privilege('anon', 'public.is_admin()', 'execute'),
  'anon still may not execute is_admin()');

set local role anon;
select is(public.keepalive_ping(), true, 'keepalive_ping() returns true as anon');
reset role;

select is(
  (select prosecdef from pg_proc where oid = 'public.keepalive_ping()'::regprocedure),
  false, 'keepalive_ping() runs as the caller, not as definer');

select * from finish();
rollback;
