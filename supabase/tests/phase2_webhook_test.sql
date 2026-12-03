-- Phase 2 replay test: feeds saved Meta webhook payloads through process_webhook_event and checks the result.
-- Run as one statement (Supabase SQL editor or MCP execute_sql). Everything is rolled back; it raises on failure.
begin;

create temp table fx (n int, payload jsonb) on commit drop;
insert into fx values
-- 1. text from a new customer
(1, '{"object":"whatsapp_business_account","entry":[{"id":"WABA","changes":[{"field":"messages","value":{"messaging_product":"whatsapp","metadata":{"display_phone_number":"15550000000","phone_number_id":"PNID"},"contacts":[{"profile":{"name":"Test Customer"},"wa_id":"60100000001"}],"messages":[{"from":"60100000001","id":"wamid.TEST1","timestamp":"1796270000","type":"text","text":{"body":"Hi, is this still available?"}}]}}]}]}'),
-- 2. image with caption
(2, '{"object":"whatsapp_business_account","entry":[{"id":"WABA","changes":[{"field":"messages","value":{"messaging_product":"whatsapp","contacts":[{"profile":{"name":"Test Customer"},"wa_id":"60100000001"}],"messages":[{"from":"60100000001","id":"wamid.TEST2","timestamp":"1796270060","type":"image","image":{"id":"MEDIA_IMG","mime_type":"image/jpeg","sha256":"x","caption":"this one"}}]}}]}]}'),
-- 3. voice note
(3, '{"object":"whatsapp_business_account","entry":[{"id":"WABA","changes":[{"field":"messages","value":{"messaging_product":"whatsapp","contacts":[{"profile":{"name":"Test Customer"},"wa_id":"60100000001"}],"messages":[{"from":"60100000001","id":"wamid.TEST3","timestamp":"1796270120","type":"audio","audio":{"id":"MEDIA_AUD","mime_type":"audio/ogg; codecs=opus","voice":true}}]}}]}]}'),
-- 4. document
(4, '{"object":"whatsapp_business_account","entry":[{"id":"WABA","changes":[{"field":"messages","value":{"messaging_product":"whatsapp","contacts":[{"profile":{"name":"Test Customer"},"wa_id":"60100000001"}],"messages":[{"from":"60100000001","id":"wamid.TEST4","timestamp":"1796270180","type":"document","document":{"id":"MEDIA_DOC","mime_type":"application/pdf","filename":"quote.pdf"}}]}}]}]}'),
-- 5. duplicate delivery of message 1 (Meta retry)
(5, '{"object":"whatsapp_business_account","entry":[{"id":"WABA","changes":[{"field":"messages","value":{"messaging_product":"whatsapp","contacts":[{"profile":{"name":"Test Customer"},"wa_id":"60100000001"}],"messages":[{"from":"60100000001","id":"wamid.TEST1","timestamp":"1796270000","type":"text","text":{"body":"Hi, is this still available?"}}]}}]}]}'),
-- 6. second customer, sticker (stored as unsupported type, no media download)
(6, '{"object":"whatsapp_business_account","entry":[{"id":"WABA","changes":[{"field":"messages","value":{"messaging_product":"whatsapp","contacts":[{"profile":{"name":"Other"},"wa_id":"60100000002"}],"messages":[{"from":"60100000002","id":"wamid.TEST6","timestamp":"1796270200","type":"sticker","sticker":{"id":"MEDIA_STK","mime_type":"image/webp"}}]}}]}]}'),
-- 7-8. statuses for an outbound message, out of order: read arrives before delivered
(7, '{"object":"whatsapp_business_account","entry":[{"id":"WABA","changes":[{"field":"messages","value":{"messaging_product":"whatsapp","statuses":[{"id":"wamid.OUT1","status":"read","timestamp":"1796270300","recipient_id":"60100000001"}]}}]}]}'),
(8, '{"object":"whatsapp_business_account","entry":[{"id":"WABA","changes":[{"field":"messages","value":{"messaging_product":"whatsapp","statuses":[{"id":"wamid.OUT1","status":"delivered","timestamp":"1796270290","recipient_id":"60100000001"}]}}]}]}');

do $$
declare
  r record;
  media_returned int := 0;
  n int;
  conv uuid;
begin
  for r in select * from fx order by fx.n loop
    if r.n = 7 then
      -- create the outbound message the statuses refer to
      select c.id into conv from public.conversations c join public.contacts k on k.id = c.contact_id where k.phone = '60100000001';
      insert into public.messages (conversation_id, direction, wa_message_id, type, text, status)
        values (conv, 'outbound', 'wamid.OUT1', 'text', 'Yes, we can deliver.', 'sent');
    end if;
    with ev as (insert into public.webhook_events (payload) values (r.payload) returning id)
    select count(*) into n from ev, public.process_webhook_event(ev.id);
    media_returned := media_returned + n;
  end loop;

  select count(*) into n from public.webhook_events e join fx on fx.payload = e.payload where e.processed_at is null;
  if n <> 0 then raise exception 'unprocessed events: % (error: %)', n, (select error from public.webhook_events where error is not null limit 1); end if;

  select count(*) into n from public.messages where wa_message_id like 'wamid.TEST%';
  if n <> 5 then raise exception 'expected 5 inbound messages (duplicate ignored), got %', n; end if;

  select count(*) into n from public.media m join public.messages x on x.id = m.message_id where x.wa_message_id like 'wamid.TEST%';
  if n <> 3 or media_returned <> 3 then raise exception 'expected 3 media rows (image, audio, document), got % / returned %', n, media_returned; end if;

  if (select text from public.messages where wa_message_id = 'wamid.TEST2') <> 'this one' then raise exception 'caption not stored as text'; end if;
  if (select type from public.messages where wa_message_id = 'wamid.TEST6') <> 'sticker' then raise exception 'sticker type not kept'; end if;

  select count(*) into n from public.leads l join public.contacts k on k.id = l.contact_id where k.phone in ('60100000001', '60100000002');
  if n <> 2 then raise exception 'expected one lead per new contact, got %', n; end if;
  if exists (select 1 from public.leads l join public.contacts k on k.id = l.contact_id join public.pipeline_stages s on s.id = l.stage_id
             where k.phone = '60100000001' and s.position <> (select min(position) from public.pipeline_stages)) then
    raise exception 'lead not in first stage';
  end if;
  if exists (select 1 from public.leads l join public.contacts k on k.id = l.contact_id join public.profiles p on p.id = l.owner_id
             where k.phone like '601000000%' and (p.role <> 'agent' or p.status <> 'active')) then
    raise exception 'owner is not an active agent';
  end if;

  if (select profile_name from public.contacts where phone = '60100000001') <> 'Test Customer' then raise exception 'profile name missing'; end if;

  select c.id into conv from public.conversations c join public.contacts k on k.id = c.contact_id where k.phone = '60100000001';
  if (select window_expires_at from public.conversations where id = conv) <> to_timestamp(1796270180) + interval '24 hours' then
    raise exception 'window not 24h after last inbound';
  end if;

  if (select status from public.messages where wa_message_id = 'wamid.OUT1') <> 'read' then
    raise exception 'status moved backwards: %', (select status from public.messages where wa_message_id = 'wamid.OUT1');
  end if;

  raise notice 'phase2 webhook replay: all checks passed';
end $$;

select 'phase2 webhook replay: all checks passed' as result;
rollback;
