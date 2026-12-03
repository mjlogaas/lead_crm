-- Phase 5 search test: search_messages ranking, paging, edge-case queries and access.
-- Run as one statement (Supabase SQL editor or MCP execute_sql). Everything is rolled back; it raises on failure.
begin;

do $$
declare
  staff uuid;
  conv uuid;
  n int;
  r record;
  seen uuid[] := '{}';
  cur_at timestamptz;
  cur_id uuid;
  first_id uuid;
  txt text;
begin
  select id into staff from public.profiles where status = 'active' limit 1;
  if staff is null then raise exception 'test needs one active profile'; end if;

  insert into public.contacts (phone, profile_name) values ('60177700001', 'Search Tester');
  insert into public.conversations (contact_id) select id from public.contacts where phone = '60177700001' returning id into conv;
  insert into public.messages (conversation_id, direction, wa_message_id, type, text, created_at) values
    (conv, 'inbound',  'wamid.S1', 'text', 'Is the red bag still available?', '2026-12-01 10:00:00+00'),
    (conv, 'outbound', 'wamid.S2', 'text', 'Yes the red bag is available', '2026-12-01 10:05:00+00'),
    (conv, 'inbound',  'wamid.S3', 'text', 'tiezeta one', '2026-12-01 11:00:00+00'),
    (conv, 'inbound',  'wamid.S4', 'text', 'tiezeta two', '2026-12-01 11:00:00+00'),
    (conv, 'inbound',  'wamid.S5', 'text', '<script>alert(1)</script> zebra', '2026-12-01 12:00:00+00');

  -- active staff
  perform set_config('request.jwt.claims', json_build_object('sub', staff, 'role', 'authenticated')::text, true);
  set local role authenticated;

  select count(*) into n from public.search_messages('red bag');
  if n <> 2 then raise exception 'red bag: expected 2 rows, got %', n; end if;

  select * into r from public.search_messages('red bag') limit 1;
  if r.direction <> 'outbound' then raise exception 'newest first: expected the outbound reply first'; end if;
  if position(chr(57344) in r.snippet) = 0 or position(chr(57345) in r.snippet) = 0 then
    raise exception 'snippet lacks match markers: %', r.snippet;
  end if;

  select count(*) into n from public.search_messages('a');
  if n <> 0 then raise exception 'one character must return no rows, got %', n; end if;
  select count(*) into n from public.search_messages('   ');
  if n <> 0 then raise exception 'blank must return no rows, got %', n; end if;

  foreach txt in array array['%', '"', '-', 'bag & | :', '_', E'\', '(((', 'bag OR'] loop
    perform * from public.search_messages(txt); -- must not raise
  end loop;

  -- keyset paging over two messages with identical created_at
  loop
    select * into r from public.search_messages('tiezeta', cur_at, cur_id, 1);
    exit when not found;
    if r.message_id = any (seen) then raise exception 'message repeated across pages'; end if;
    seen := seen || r.message_id;
    cur_at := r.created_at;
    cur_id := r.message_id;
    exit when array_length(seen, 1) > 5;
  end loop;
  if coalesce(array_length(seen, 1), 0) <> 2 then raise exception 'paging: expected 2 tiezeta rows, got %', coalesce(array_length(seen, 1), 0); end if;

  -- the RPC adds no markup of its own (ts_headline may drop tags from the text; the client renders text, never HTML)
  select snippet into txt from public.search_messages('zebra') limit 1;
  if position('zebra' in txt) = 0 or position('<mark' in txt) > 0 then raise exception 'unexpected snippet: %', txt; end if;

  -- signed-in user without a profile (same as a disabled user): no rows
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', gen_random_uuid(), 'role', 'authenticated')::text, true);
  set local role authenticated;
  select count(*) into n from public.search_messages('red bag');
  if n <> 0 then raise exception 'user without active profile saw % rows', n; end if;

  -- anonymous: not allowed to call it at all
  reset role;
  set local role anon;
  begin
    perform * from public.search_messages('red bag');
    raise exception 'anon could call search_messages';
  exception when insufficient_privilege then
    null;
  end;
  reset role;
end
$$;

rollback;
select 'phase5 search test passed' as result;
