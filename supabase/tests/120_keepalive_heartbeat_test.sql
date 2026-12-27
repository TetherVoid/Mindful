-- Migration 20261230040412: keepalive_ping() stamps keepalive_heartbeat, and
-- anon can reach that table only through the function.

begin;
create extension if not exists pgtap with schema extensions;
select plan(7);

select has_table('public', 'keepalive_heartbeat', 'keepalive_heartbeat exists');
select is((select count(*)::int from public.keepalive_heartbeat), 1, 'it holds one row');
select ok(not has_table_privilege('anon', 'public.keepalive_heartbeat', 'select'),
  'anon may not read keepalive_heartbeat');
select ok(not has_table_privilege('anon', 'public.keepalive_heartbeat', 'update'),
  'anon may not write keepalive_heartbeat');
select ok(not has_function_privilege('authenticated', 'public.keepalive_ping()', 'execute'),
  'authenticated may not execute keepalive_ping()');

select (select beats from public.keepalive_heartbeat) as before_beats \gset
set local role anon;
select is(public.keepalive_ping(), true, 'keepalive_ping() returns true as anon');
reset role;
select is((select beats from public.keepalive_heartbeat), :before_beats + 1,
  'the call counted one beat');

select * from finish();
rollback;
