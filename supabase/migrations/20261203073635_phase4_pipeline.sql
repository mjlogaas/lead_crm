-- Phase 4: lead history, and the lead fields the pipeline needs from inbox().

-- History: one lead_events row when a lead is created and whenever its stage or owner changes.
-- actor_id is the signed-in user; null for the webhook (round-robin on creation).
create function private.log_lead_event() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    insert into public.lead_events (lead_id, actor_id, to_stage_id, to_owner_id)
      values (new.id, (select auth.uid()), new.stage_id, new.owner_id);
  elsif new.stage_id is distinct from old.stage_id or new.owner_id is distinct from old.owner_id then
    insert into public.lead_events (lead_id, actor_id, from_stage_id, to_stage_id, from_owner_id, to_owner_id)
      values (new.id, (select auth.uid()), old.stage_id, new.stage_id, old.owner_id, new.owner_id);
  end if;
  return null;
end
$$;
revoke execute on function private.log_lead_event() from public, anon, authenticated;

create trigger leads_history after insert or update of stage_id, owner_id on public.leads
  for each row execute function private.log_lead_event();

-- Existing leads get a creation entry so every history starts somewhere.
insert into public.lead_events (lead_id, to_stage_id, to_owner_id, created_at)
  select l.id, l.stage_id, l.owner_id, l.created_at from public.leads l
  where not exists (select 1 from public.lead_events e where e.lead_id = l.id);

-- inbox() gains stage_id and the lead's created date (the pipeline reads the same rows).
drop function public.inbox();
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
  stage_id bigint,
  stage_name text,
  owner_id uuid,
  owner_name text,
  lead_created_at timestamptz,
  lost_reason text
)
language sql stable security invoker set search_path = ''
as $$
  select c.id, k.phone, k.profile_name, c.last_message_at, c.window_expires_at,
    m.text, m.type, m.direction, m.sender_id,
    (select count(*)::int from public.messages u
      where u.conversation_id = c.id and u.direction = 'inbound'
        and u.created_at > coalesce(r.last_read_at, '-infinity')),
    l.id, l.stage_id, s.name, l.owner_id, p.name, l.created_at, l.lost_reason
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
revoke execute on function public.inbox() from public, anon;
grant execute on function public.inbox() to authenticated;
