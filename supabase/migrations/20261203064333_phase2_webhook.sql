-- Phase 2: process stored WhatsApp webhook events into contacts, leads, conversations, messages and media.
-- The whatsapp-webhook Edge Function stores each raw POST in webhook_events, then calls process_webhook_event.

alter table public.media add column wa_media_id text;

-- Private bucket for downloaded WhatsApp media. Uploads use the service role; staff read through signed URLs.
insert into storage.buckets (id, name, public) values ('media', 'media', false) on conflict (id) do nothing;
create policy media_objects_select on storage.objects for select to authenticated
  using (bucket_id = 'media' and (select private.is_active()));

-- Next owner for a new lead: active agents in turn (by id), after the last one picked. Null when none.
-- Caller must hold the settings row lock.
create function private.next_round_robin_owner() returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  last_id uuid;
  next_id uuid;
begin
  select round_robin_last_user_id into last_id from public.settings where id;
  select p.id into next_id from public.profiles p
    where p.role = 'agent' and p.status = 'active' and (last_id is null or p.id > last_id)
    order by p.id limit 1;
  if next_id is null then
    select p.id into next_id from public.profiles p
      where p.role = 'agent' and p.status = 'active' order by p.id limit 1;
  end if;
  if next_id is not null then
    update public.settings set round_robin_last_user_id = next_id where id;
  end if;
  return next_id;
end
$$;

-- Processes one webhook event in one transaction. Safe to run again: messages are unique by wa_message_id.
-- Returns the media rows created, for the Edge Function to download.
create function public.process_webhook_event(event_id bigint)
returns table (media_id uuid, wa_media_id text, conversation_id uuid)
language plpgsql security definer set search_path = ''
as $$
declare
  ev public.webhook_events;
  val jsonb;
  msg jsonb;
  st jsonb;
  names jsonb;
  v_contact_id uuid;
  v_conversation_id uuid;
  v_message_id uuid;
  v_type text;
  v_text text;
  v_at timestamptz;
  v_media jsonb;
  v_stage_id bigint;
  v_rank_new int;
  v_new_media jsonb := '[]';
begin
  select * into ev from public.webhook_events where id = event_id for update;
  if not found or ev.processed_at is not null then return; end if;

  begin
    for val in
      select c -> 'value' from jsonb_array_elements(coalesce(ev.payload -> 'entry', '[]')) e,
        jsonb_array_elements(coalesce(e -> 'changes', '[]')) c
      where c ->> 'field' = 'messages'
    loop
      -- wa_id -> profile name, from the contacts block.
      select coalesce(jsonb_object_agg(x ->> 'wa_id', x -> 'profile' ->> 'name'), '{}') into names
        from jsonb_array_elements(coalesce(val -> 'contacts', '[]')) x;

      for msg in select * from jsonb_array_elements(coalesce(val -> 'messages', '[]')) loop
        insert into public.contacts (phone, profile_name) values (msg ->> 'from', names ->> (msg ->> 'from'))
          on conflict (phone) do update set profile_name = coalesce(excluded.profile_name, public.contacts.profile_name)
          returning id into v_contact_id;

        -- New contact: lead in the first stage, owner by round-robin (row lock serializes the pointer).
        if not exists (select 1 from public.leads where contact_id = v_contact_id) then
          perform 1 from public.settings where id for update;
          select id into v_stage_id from public.pipeline_stages order by position, id limit 1;
          insert into public.leads (contact_id, stage_id, owner_id)
            values (v_contact_id, v_stage_id, private.next_round_robin_owner())
            on conflict (contact_id) do nothing;
        end if;

        insert into public.conversations (contact_id) values (v_contact_id)
          on conflict (contact_id) do update set contact_id = excluded.contact_id
          returning id into v_conversation_id;

        v_type := msg ->> 'type';
        v_at := to_timestamp((msg ->> 'timestamp')::bigint);
        v_media := case when v_type in ('image', 'audio', 'document') then msg -> v_type end;
        v_text := coalesce(
          msg -> 'text' ->> 'body',
          v_media ->> 'caption',
          msg -> 'button' ->> 'text',
          msg -> 'interactive' -> 'button_reply' ->> 'title',
          msg -> 'interactive' -> 'list_reply' ->> 'title');

        v_message_id := null;
        insert into public.messages (conversation_id, direction, wa_message_id, type, text, status, raw, created_at)
          values (v_conversation_id, 'inbound', msg ->> 'id', v_type, v_text, 'received', msg, v_at)
          on conflict (wa_message_id) do nothing
          returning id into v_message_id;

        if v_message_id is not null then -- skip duplicates (Meta retries)
          update public.conversations set
            last_message_at = greatest(last_message_at, v_at),
            last_inbound_at = greatest(last_inbound_at, v_at),
            window_expires_at = greatest(last_inbound_at, v_at) + interval '24 hours'
          where id = v_conversation_id;

          if v_media is not null then
            insert into public.media (message_id, wa_media_id, mime_type, status)
              values (v_message_id, v_media ->> 'id', v_media ->> 'mime_type', 'pending');
            v_new_media := v_new_media || jsonb_build_object(
              'media_id', (select m.id from public.media m where m.message_id = v_message_id),
              'wa_media_id', v_media ->> 'id', 'conversation_id', v_conversation_id);
          end if;
        end if;
      end loop;

      -- Delivery status of our outbound messages. Never move backwards (events can arrive out of order).
      for st in select * from jsonb_array_elements(coalesce(val -> 'statuses', '[]')) loop
        v_rank_new := case st ->> 'status' when 'sent' then 1 when 'delivered' then 2 when 'read' then 3 when 'failed' then 4 else 0 end;
        update public.messages m set
          status = st ->> 'status',
          error = case when st ->> 'status' = 'failed' then coalesce(st -> 'errors' -> 0 ->> 'title', 'Failed') else m.error end
        where m.wa_message_id = st ->> 'id' and m.direction = 'outbound'
          and v_rank_new > case m.status when 'sent' then 1 when 'delivered' then 2 when 'read' then 3 when 'failed' then 4 else 0 end;
      end loop;
    end loop;

    update public.webhook_events set processed_at = now(), attempts = attempts + 1, error = null where id = event_id;
  exception when others then
    -- Roll back this event's changes, keep it for the cron sweep to retry.
    update public.webhook_events set attempts = attempts + 1, error = sqlerrm where id = event_id;
    return;
  end;

  return query select (x ->> 'media_id')::uuid, x ->> 'wa_media_id', (x ->> 'conversation_id')::uuid
    from jsonb_array_elements(v_new_media) x;
end
$$;

revoke execute on function public.process_webhook_event(bigint) from public, anon, authenticated;
grant execute on function public.process_webhook_event(bigint) to service_role;
revoke execute on function private.next_round_robin_owner() from public, anon, authenticated;

-- Every minute: retry unprocessed events and media downloads that did not finish (whatsapp-webhook ?sweep=1).
select cron.schedule('whatsapp-sweep', '* * * * *', $cron$
  select net.http_post(
    url := 'https://lxvgxygtifjqbnwgvasw.supabase.co/functions/v1/whatsapp-webhook?sweep=1',
    headers := '{"Content-Type": "application/json"}'::jsonb,
    body := '{}'::jsonb)
$cron$);
