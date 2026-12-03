-- Phase 1: core schema, helper functions and row-level security.
-- Writes that come from WhatsApp or admin actions go through Edge Functions with the service role,
-- so many tables have read policies only.

drop function if exists public.ping();

-- Enums -------------------------------------------------------------------
create type public.user_role as enum ('admin', 'agent');
create type public.user_status as enum ('invited', 'active', 'disabled');
create type public.message_direction as enum ('inbound', 'outbound');
create type public.media_status as enum ('pending', 'stored', 'failed');

-- Tables ------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  name text not null check (btrim(name) <> ''),
  email text not null,
  role public.user_role not null default 'agent',
  status public.user_status not null default 'invited',
  last_active timestamptz,
  created_at timestamptz not null default now()
);

create table public.pipeline_stages (
  id bigint generated always as identity primary key,
  name text not null unique check (btrim(name) <> ''),
  position int not null
);

create table public.contacts (
  id uuid primary key default gen_random_uuid(),
  phone text not null unique,
  profile_name text,
  tags text[] not null default '{}',
  created_at timestamptz not null default now()
);

create table public.leads (
  id uuid primary key default gen_random_uuid(),
  contact_id uuid not null unique references public.contacts (id) on delete cascade,
  stage_id bigint not null references public.pipeline_stages (id) on delete restrict,
  owner_id uuid references public.profiles (id) on delete set null, -- null = Unassigned
  lost_reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index leads_stage_id_idx on public.leads (stage_id);
create index leads_owner_id_idx on public.leads (owner_id);

create table public.lead_events (
  id bigint generated always as identity primary key,
  lead_id uuid not null references public.leads (id) on delete cascade,
  actor_id uuid references public.profiles (id) on delete set null,
  from_stage_id bigint references public.pipeline_stages (id) on delete set null,
  to_stage_id bigint references public.pipeline_stages (id) on delete set null,
  from_owner_id uuid references public.profiles (id) on delete set null,
  to_owner_id uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);
create index lead_events_lead_id_idx on public.lead_events (lead_id, created_at desc);
create index lead_events_actor_id_idx on public.lead_events (actor_id);
create index lead_events_from_stage_id_idx on public.lead_events (from_stage_id);
create index lead_events_to_stage_id_idx on public.lead_events (to_stage_id);
create index lead_events_from_owner_id_idx on public.lead_events (from_owner_id);
create index lead_events_to_owner_id_idx on public.lead_events (to_owner_id);

create table public.conversations (
  id uuid primary key default gen_random_uuid(),
  contact_id uuid not null unique references public.contacts (id) on delete cascade,
  last_message_at timestamptz,
  last_inbound_at timestamptz,
  window_expires_at timestamptz,
  created_at timestamptz not null default now()
);
create index conversations_last_message_at_idx on public.conversations (last_message_at desc);

create table public.messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  direction public.message_direction not null,
  wa_message_id text unique, -- null while an outbound message is still sending
  type text not null default 'text',
  text text,
  status text,
  error text,
  sender_id uuid references public.profiles (id) on delete set null,
  raw jsonb,
  created_at timestamptz not null default now(),
  search tsvector generated always as (to_tsvector('simple', coalesce(text, ''))) stored
);
create index messages_conversation_created_idx on public.messages (conversation_id, created_at desc);
create index messages_sender_id_idx on public.messages (sender_id);
create index messages_search_idx on public.messages using gin (search);

create table public.media (
  id uuid primary key default gen_random_uuid(),
  message_id uuid not null references public.messages (id) on delete cascade,
  storage_key text,
  mime_type text,
  size bigint,
  status public.media_status not null default 'pending',
  error text,
  created_at timestamptz not null default now()
);
create index media_message_id_idx on public.media (message_id);
create index media_pending_idx on public.media (created_at) where status = 'pending';

create table public.notes (
  id uuid primary key default gen_random_uuid(),
  lead_id uuid not null references public.leads (id) on delete cascade,
  author_id uuid references public.profiles (id) on delete set null,
  text text not null check (btrim(text) <> ''),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index notes_lead_id_idx on public.notes (lead_id, created_at);
create index notes_author_id_idx on public.notes (author_id);

create table public.conversation_reads (
  user_id uuid not null references public.profiles (id) on delete cascade,
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  last_read_at timestamptz not null default now(),
  primary key (user_id, conversation_id)
);
create index conversation_reads_conversation_id_idx on public.conversation_reads (conversation_id);

-- Single-row settings table.
create table public.settings (
  id boolean primary key default true check (id),
  round_robin_last_user_id uuid references public.profiles (id) on delete set null,
  retention_days int check (retention_days is null or retention_days > 0), -- null = keep forever
  sound_default boolean not null default false
);
create index settings_round_robin_idx on public.settings (round_robin_last_user_id);

create table public.webhook_events (
  id bigint generated always as identity primary key,
  payload jsonb not null,
  received_at timestamptz not null default now(),
  processed_at timestamptz,
  attempts int not null default 0,
  error text
);
create index webhook_events_unprocessed_idx on public.webhook_events (received_at) where processed_at is null;

-- Seed --------------------------------------------------------------------
insert into public.pipeline_stages (name, position) values
  ('New', 1), ('Contacted', 2), ('Qualified', 3), ('Won', 4), ('Lost', 5);
insert into public.settings default values;

-- Helper functions --------------------------------------------------------
create function public.is_active() returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.profiles where id = (select auth.uid()) and status = 'active')
$$;

create function public.is_admin() returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.profiles where id = (select auth.uid()) and status = 'active' and role = 'admin')
$$;

-- Called by an invited user after setting a password.
create function public.accept_invite() returns void
language sql security definer set search_path = ''
as $$
  update public.profiles set status = 'active', last_active = now()
  where id = (select auth.uid()) and status = 'invited'
$$;

-- Ends every session of a user. Service role only (admin-users Edge Function).
create function public.end_user_sessions(target uuid) returns void
language sql security definer set search_path = ''
as $$
  delete from auth.sessions where user_id = target
$$;

revoke execute on function public.is_active(), public.is_admin(), public.accept_invite(), public.end_user_sessions(uuid) from public, anon;
grant execute on function public.is_active(), public.is_admin(), public.accept_invite() to authenticated;
revoke execute on function public.end_user_sessions(uuid) from authenticated;
grant execute on function public.end_user_sessions(uuid) to service_role;

-- Grants: nothing for anonymous visitors; column-limited updates for staff.
revoke all on all tables in schema public from anon;
revoke update on public.leads, public.contacts, public.notes from authenticated;
grant update (stage_id, owner_id, lost_reason, updated_at) on public.leads to authenticated;
grant update (tags) on public.contacts to authenticated;
grant update (text, updated_at) on public.notes to authenticated;

-- Row-level security -----------------------------------------------------
alter table public.profiles enable row level security;
alter table public.pipeline_stages enable row level security;
alter table public.contacts enable row level security;
alter table public.leads enable row level security;
alter table public.lead_events enable row level security;
alter table public.conversations enable row level security;
alter table public.messages enable row level security;
alter table public.media enable row level security;
alter table public.notes enable row level security;
alter table public.conversation_reads enable row level security;
alter table public.settings enable row level security;
alter table public.webhook_events enable row level security;

-- profiles: own row always (so a disabled user can see why), all rows for active staff.
-- Changes go through the admin-users Edge Function.
create policy profiles_select on public.profiles for select to authenticated
  using (id = (select auth.uid()) or (select public.is_active()));

create policy stages_select on public.pipeline_stages for select to authenticated using ((select public.is_active()));
create policy stages_insert on public.pipeline_stages for insert to authenticated with check ((select public.is_admin()));
create policy stages_update on public.pipeline_stages for update to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
create policy stages_delete on public.pipeline_stages for delete to authenticated using ((select public.is_admin()));

create policy contacts_select on public.contacts for select to authenticated using ((select public.is_active()));
create policy contacts_update on public.contacts for update to authenticated using ((select public.is_active())) with check ((select public.is_active()));
create policy contacts_delete on public.contacts for delete to authenticated using ((select public.is_admin()));

create policy leads_select on public.leads for select to authenticated using ((select public.is_active()));
create policy leads_update on public.leads for update to authenticated using ((select public.is_active())) with check ((select public.is_active()));
create policy leads_delete on public.leads for delete to authenticated using ((select public.is_admin()));

create policy lead_events_select on public.lead_events for select to authenticated using ((select public.is_active()));

create policy conversations_select on public.conversations for select to authenticated using ((select public.is_active()));
create policy conversations_delete on public.conversations for delete to authenticated using ((select public.is_admin()));

create policy messages_select on public.messages for select to authenticated using ((select public.is_active()));
create policy messages_delete on public.messages for delete to authenticated using ((select public.is_admin()));

create policy media_select on public.media for select to authenticated using ((select public.is_active()));
create policy media_delete on public.media for delete to authenticated using ((select public.is_admin()));

create policy notes_select on public.notes for select to authenticated using ((select public.is_active()));
create policy notes_insert on public.notes for insert to authenticated
  with check ((select public.is_active()) and author_id = (select auth.uid()));
create policy notes_update on public.notes for update to authenticated
  using ((select public.is_active()) and author_id = (select auth.uid()))
  with check ((select public.is_active()) and author_id = (select auth.uid()));
create policy notes_delete on public.notes for delete to authenticated
  using ((select public.is_admin()) or ((select public.is_active()) and author_id = (select auth.uid())));

create policy reads_select on public.conversation_reads for select to authenticated
  using ((select public.is_active()) and user_id = (select auth.uid()));
create policy reads_insert on public.conversation_reads for insert to authenticated
  with check ((select public.is_active()) and user_id = (select auth.uid()));
create policy reads_update on public.conversation_reads for update to authenticated
  using ((select public.is_active()) and user_id = (select auth.uid()))
  with check ((select public.is_active()) and user_id = (select auth.uid()));

create policy settings_select on public.settings for select to authenticated using ((select public.is_active()));
create policy settings_update on public.settings for update to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));

create policy webhook_events_select on public.webhook_events for select to authenticated using ((select public.is_admin()));
