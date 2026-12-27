-- The keep-alive writes a heartbeat, so Supabase counts it as user activity.
--
-- 20261219102623 gave anon keepalive_ping(), which returned true and touched
-- no table. Every daily call from 21 Dec succeeded, yet Supabase warned on
-- 26 Dec that the project had been idle for more than seven days: one query a
-- day that reads nothing is not enough "user database activity".
--
-- keepalive_heartbeat holds one row: when the keep-alive last ran and how many
-- times. keepalive_ping() now updates that row and returns true. It runs as
-- its owner (security definer, empty search_path, no arguments) because anon
-- has no privilege on the table and gets none. RLS is on with no policies, so
-- the table is closed to anon and authenticated through the API. Nothing a
-- student wrote is involved. anon may still execute only this function.
-- Tests: supabase/tests/120_keepalive_heartbeat_test.sql.

create table if not exists public.keepalive_heartbeat (
  id smallint primary key default 1 check (id = 1),
  beat_at timestamptz not null default now(),
  beats bigint not null default 0
);

alter table public.keepalive_heartbeat enable row level security;
revoke all on table public.keepalive_heartbeat from public, anon, authenticated;

insert into public.keepalive_heartbeat (id) values (1) on conflict (id) do nothing;

create or replace function public.keepalive_ping()
returns boolean
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  update public.keepalive_heartbeat
     set beat_at = now(), beats = beats + 1
   where id = 1;
  return true;
end;
$$;

revoke execute on function public.keepalive_ping() from public, authenticated;
grant execute on function public.keepalive_ping() to anon;
