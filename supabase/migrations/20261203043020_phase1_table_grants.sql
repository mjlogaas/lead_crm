-- This project does not grant table privileges by default. Grant explicitly; RLS still filters rows.

-- Never let API roles TRUNCATE (bypasses RLS), add triggers or reference tables.
revoke truncate, trigger, references on all tables in schema public from anon, authenticated;

-- Service role (Edge Functions, cron jobs): full data access, now and for future tables.
grant select, insert, update, delete on all tables in schema public to service_role;
grant usage, select on all sequences in schema public to service_role;
alter default privileges in schema public grant select, insert, update, delete on tables to service_role;
alter default privileges in schema public grant usage, select on sequences to service_role;

-- Signed-in staff: read everything (RLS limits it to active users), write only where a policy allows.
grant select on all tables in schema public to authenticated;
grant insert, update, delete on public.pipeline_stages to authenticated;
grant usage, select on sequence public.pipeline_stages_id_seq to authenticated;
grant delete on public.contacts, public.leads, public.conversations, public.messages, public.media to authenticated;
grant insert, delete on public.notes to authenticated;
grant insert, update on public.conversation_reads to authenticated;
grant update on public.settings to authenticated;
-- Column-limited updates (leads, contacts, notes) were granted in phase1_schema.
