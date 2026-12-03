-- Phase 5: search over message text (flow 4). Runs with the caller's RLS, so only active staff get rows.
-- Matches are whole words ('simple' config, no stemming). The snippet marks each match with U+E000 (start) and
-- U+E001 (end); the app splits on them, so customer text is never treated as HTML.
create function public.search_messages(
  q text,
  cursor_at timestamptz default null,
  cursor_id uuid default null,
  page_size int default 30
)
returns table (
  message_id uuid,
  conversation_id uuid,
  phone text,
  profile_name text,
  direction public.message_direction,
  created_at timestamptz,
  snippet text
)
language sql stable security invoker set search_path = ''
as $$
  with query as (
    select websearch_to_tsquery('simple', q) as tsq where length(btrim(q)) >= 2
  )
  select m.id, m.conversation_id, k.phone, k.profile_name, m.direction, m.created_at,
    ts_headline('simple', coalesce(m.text, ''), query.tsq,
      'StartSel=' || chr(57344) || ', StopSel=' || chr(57345) || ', MaxFragments=1, MaxWords=20, MinWords=8')
  from query
  join public.messages m on m.search @@ query.tsq
  join public.conversations c on c.id = m.conversation_id
  join public.contacts k on k.id = c.contact_id
  where cursor_at is null or (m.created_at, m.id) < (cursor_at, cursor_id)
  order by m.created_at desc, m.id desc
  limit greatest(1, least(page_size, 50))
$$;

revoke execute on function public.search_messages(text, timestamptz, uuid, int) from public, anon;
grant execute on function public.search_messages(text, timestamptz, uuid, int) to authenticated;
