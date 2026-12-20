-- A function the daily keep-alive can call as anon, so the Free plan project
-- sees one successful database request a day and is not paused.
--
-- /api/keepalive used to read `profiles` as anon. Every SELECT policy on every
-- public table calls a helper (is_admin(), is_deactivated(), is_class_teacher()
-- ...) and EXECUTE on those is revoked from anon on purpose, so the read failed
-- with 42501 and PostgREST answered 401. Supabase does not count refused
-- requests as activity, and the project was paused on 18 Dec 2026 although the
-- schedule had run every day since 12 Dec.
--
-- keepalive_ping() returns true and touches no table. anon is the only role
-- given EXECUTE; nothing else about anon's privileges changes, and no helper is
-- opened up.
-- Tests: supabase/tests/110_keepalive_ping_test.sql.

create or replace function public.keepalive_ping()
returns boolean
language sql
stable
security invoker
set search_path = ''
as $$ select true $$;

revoke execute on function public.keepalive_ping() from public, authenticated;
grant execute on function public.keepalive_ping() to anon;
