-- Phase 3: inbox list, per-user read state, realtime, deleting failed replies.

-- Realtime: the app listens to these tables (RLS still decides who receives each row).
alter publication supabase_realtime add table public.messages, public.conversations, public.leads;

-- One row per chat for the signed-in user, newest first. Runs with the caller's RLS.
create function public.inbox()
returns table (
  conversation_id uuid,
  phone text,
  profile_name text,
  last_message_at timestamptz,
  window_expires_at timestamptz,
  last_text text,
  last_type text,
  last_direction public.message_direction,
  last_sender_id uuid,
  unread int,
  lead_id uuid,
  stage_name text,
  owner_id uuid,
  owner_name text
)
language sql stable security invoker set search_path = ''
as $$
  select c.id, k.phone, k.profile_name, c.last_message_at, c.window_expires_at,
    m.text, m.type, m.direction, m.sender_id,
    (select count(*)::int from public.messages u
      where u.conversation_id = c.id and u.direction = 'inbound'
        and u.created_at > coalesce(r.last_read_at, '-infinity')),
    l.id, s.name, l.owner_id, p.name
  from public.conversations c
  join public.contacts k on k.id = c.contact_id
  left join public.conversation_reads r on r.conversation_id = c.id and r.user_id = (select auth.uid())
  left join public.leads l on l.contact_id = c.contact_id
  left join public.pipeline_stages s on s.id = l.stage_id
  left join public.profiles p on p.id = l.owner_id
  left join lateral (
    select x.text, x.type, x.direction, x.sender_id from public.messages x
    where x.conversation_id = c.id order by x.created_at desc, x.id desc limit 1
  ) m on true
  order by c.last_message_at desc nulls last, c.created_at desc
$$;

-- Marks a chat read for the signed-in user.
create function public.mark_read(conversation uuid)
returns void
language sql security invoker set search_path = ''
as $$
  insert into public.conversation_reads (user_id, conversation_id, last_read_at)
  values ((select auth.uid()), conversation, now())
  on conflict (user_id, conversation_id) do update set last_read_at = excluded.last_read_at
$$;

revoke execute on function public.inbox(), public.mark_read(uuid) from public, anon;
grant execute on function public.inbox(), public.mark_read(uuid) to authenticated;

-- Any staff member can remove a failed reply (flow 2.6). Other deletes stay admin-only.
create policy messages_delete_failed on public.messages for delete to authenticated
  using ((select private.is_active()) and direction = 'outbound' and status = 'failed');
