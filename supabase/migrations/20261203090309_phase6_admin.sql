-- Phase 6: admin RPCs (stage reorder and delete, WhatsApp status) and the nightly purge job.

-- Sets stage positions 1..n in the order given. ids must be exactly the current stages.
create function public.reorder_stages(ids bigint[]) returns void
language plpgsql security invoker set search_path = '' as $$
begin
  if not (select private.is_admin()) then raise exception 'You do not have access.'; end if;
  if array_length(ids, 1) is distinct from (select count(*) from public.pipeline_stages)
     or exists (select 1 from public.pipeline_stages s where s.id <> all (ids))
     or (select count(distinct i) from unnest(ids) i) <> array_length(ids, 1) then
    raise exception 'The stage list is out of date. Reload and try again.';
  end if;
  update public.pipeline_stages s set position = o.n
  from unnest(ids) with ordinality as o(id, n)
  where s.id = o.id;
end $$;

-- Deletes a stage. Its leads move to move_to first (the leads_history trigger logs each move).
create function public.delete_stage(stage bigint, move_to bigint default null) returns void
language plpgsql security invoker set search_path = '' as $$
begin
  if not (select private.is_admin()) then raise exception 'You do not have access.'; end if;
  if not exists (select 1 from public.pipeline_stages where id = stage) then raise exception 'Stage not found.'; end if;
  if (select count(*) from public.pipeline_stages) = 1 then raise exception 'The last stage cannot be deleted.'; end if;
  if exists (select 1 from public.leads where stage_id = stage) then
    if move_to is null or move_to = stage or not exists (select 1 from public.pipeline_stages where id = move_to) then
      raise exception 'Choose another stage for its leads.';
    end if;
    update public.leads set stage_id = move_to, updated_at = now() where stage_id = stage;
  end if;
  delete from public.pipeline_stages where id = stage;
end $$;

-- Connection health for Admin > WhatsApp. A problem is an event that failed and is still unprocessed after 5 minutes.
create function public.whatsapp_status()
returns table (phone text, last_message_at timestamptz, last_webhook_at timestamptz, problem boolean, problem_since timestamptz, failing_events int)
language plpgsql security invoker set search_path = '' as $$
begin
  if not (select private.is_admin()) then raise exception 'You do not have access.'; end if;
  return query
  select
    (select e.payload #>> '{entry,0,changes,0,value,metadata,display_phone_number}' from public.webhook_events e
      where e.payload #> '{entry,0,changes,0,value,metadata,display_phone_number}' is not null
      order by e.received_at desc limit 1),
    (select max(m.created_at) from public.messages m where m.direction = 'inbound'),
    (select max(e.received_at) from public.webhook_events e),
    f.n > 0,
    f.since,
    f.n
  from (select count(*)::int n, min(e.received_at) since from public.webhook_events e
        where e.processed_at is null and e.error is not null and e.received_at < now() - interval '5 minutes') f;
end $$;

revoke execute on function public.reorder_stages(bigint[]), public.delete_stage(bigint, bigint), public.whatsapp_status() from public, anon;
grant execute on function public.reorder_stages(bigint[]), public.delete_stage(bigint, bigint), public.whatsapp_status() to authenticated;

-- Nightly at 03:30 UTC: delete messages and media older than settings.retention_days (purge-data does nothing when it is null).
select cron.schedule('purge-data', '30 3 * * *', $cron$
  select net.http_post(
    url := 'https://lxvgxygtifjqbnwgvasw.supabase.co/functions/v1/purge-data',
    headers := '{"Content-Type": "application/json"}'::jsonb,
    body := '{}'::jsonb)
$cron$);
