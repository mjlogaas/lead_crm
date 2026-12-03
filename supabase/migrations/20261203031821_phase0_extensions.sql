-- Phase 0: extensions for scheduled jobs (pg_cron) and HTTP calls from SQL (pg_net).
create extension if not exists pg_cron;
create extension if not exists pg_net with schema extensions;

-- Smoke-test RPC for the empty app. Drop in Phase 1 once real tables exist.
create or replace function public.ping()
returns timestamptz
language sql
stable
set search_path = ''
as $$ select now() $$;

revoke execute on function public.ping() from public;
grant execute on function public.ping() to anon, authenticated;
