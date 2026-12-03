-- Phase 5 media test: retry_media resets retryable failures only, for active staff only.
-- Run as one statement (Supabase SQL editor or MCP execute_sql). Everything is rolled back; it raises on failure.
begin;

do $$
declare
  staff uuid;
  conv uuid;
  msg uuid;
  m_ok uuid;
  m_big uuid;
  m_done uuid;
  s text;
  e text;
begin
  select id into staff from public.profiles where status = 'active' limit 1;
  insert into public.contacts (phone) values ('60177700003');
  insert into public.conversations (contact_id) select id from public.contacts where phone = '60177700003' returning id into conv;
  insert into public.messages (conversation_id, direction, wa_message_id, type, created_at)
    values (conv, 'inbound', 'wamid.M1', 'image', now()) returning id into msg;
  insert into public.media (message_id, status, error) values (msg, 'failed', 'media lookup 404') returning id into m_ok;
  insert into public.media (message_id, status, error) values (msg, 'failed', 'File too large') returning id into m_big;
  insert into public.media (message_id, status) values (msg, 'stored') returning id into m_done;

  perform set_config('request.jwt.claims', json_build_object('sub', staff, 'role', 'authenticated')::text, true);
  set local role authenticated;
  perform public.retry_media(m_ok);
  perform public.retry_media(m_big);
  perform public.retry_media(m_done);
  reset role;

  select status::text, error into s, e from public.media where id = m_ok;
  if s <> 'pending' or e is not null then raise exception 'retryable row not reset: % %', s, e; end if;
  if (select created_at from public.media where id = m_ok) > now() - interval '90 seconds' then
    raise exception 'retried row must be old enough for the next sweep';
  end if;
  select status::text, error into s, e from public.media where id = m_big;
  if s <> 'failed' or e <> 'File too large' then raise exception 'too-large row must stay failed: % %', s, e; end if;
  if (select status::text from public.media where id = m_done) <> 'stored' then raise exception 'stored row must not change'; end if;

  -- no active profile: nothing changes
  update public.media set status = 'failed', error = 'x' where id = m_ok;
  perform set_config('request.jwt.claims', json_build_object('sub', gen_random_uuid(), 'role', 'authenticated')::text, true);
  set local role authenticated;
  perform public.retry_media(m_ok);
  reset role;
  if (select status::text from public.media where id = m_ok) <> 'failed' then raise exception 'user without active profile changed a row'; end if;

  -- anonymous: cannot call
  set local role anon;
  begin
    perform public.retry_media(m_ok);
    raise exception 'anon could call retry_media';
  exception when insufficient_privilege then
    null;
  end;
  reset role;
end
$$;

rollback;
select 'phase5 media test passed' as result;
