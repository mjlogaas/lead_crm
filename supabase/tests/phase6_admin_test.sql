-- Phase 6 admin RPC checks. Runs as one DO block that always ends by raising, so nothing is kept.
-- Pass: the error reads 'PHASE6 OK'. Any other error names the failing check.
-- Uses the first active admin and the first active agent in profiles.
do $$
declare
  adm uuid := (select id from public.profiles where role = 'admin' and status = 'active' limit 1);
  agt uuid := (select id from public.profiles where role = 'agent' and status = 'active' limit 1);
  ids bigint[];
  c uuid; l uuid; s_new bigint; s_tmp bigint; st record;
  failed boolean;
begin
  -- fixtures (as owner)
  insert into public.contacts (phone) values ('60000000001') returning id into c;
  select id into s_new from public.pipeline_stages order by position limit 1;
  insert into public.leads (contact_id, stage_id) values (c, s_new) returning id into l;
  insert into public.pipeline_stages (name, position) values ('Temp test stage', 99) returning id into s_tmp;
  update public.leads set stage_id = s_tmp where id = l;
  insert into public.webhook_events (payload, received_at, error) values
    ('{"entry":[{"changes":[{"value":{"metadata":{"display_phone_number":"15550001111"}}}]}]}', now() - interval '10 minutes', 'boom'),
    ('{}', now(), 'fresh');

  -- as admin
  perform set_config('request.jwt.claims', json_build_object('sub', adm, 'role', 'authenticated')::text, true);
  set local role authenticated;

  select array_agg(id order by position desc) into ids from public.pipeline_stages;
  perform public.reorder_stages(ids);
  if (select array_agg(id order by position) from public.pipeline_stages) <> ids then raise exception 'reorder: not reversed'; end if;

  failed := false;
  begin perform public.reorder_stages(ids[2:]); exception when others then failed := true; end;
  if not failed then raise exception 'reorder: missing id accepted'; end if;

  failed := false;
  begin perform public.delete_stage(s_tmp); exception when others then failed := true; end;
  if not failed then raise exception 'delete: stage with leads deleted without move_to'; end if;

  perform public.delete_stage(s_tmp, s_new);
  if exists (select 1 from public.pipeline_stages where id = s_tmp) then raise exception 'delete: stage still there'; end if;
  if (select stage_id from public.leads where id = l) <> s_new then raise exception 'delete: lead not moved'; end if;
  if not exists (select 1 from public.lead_events where lead_id = l and to_stage_id = s_new and actor_id = adm) then
    raise exception 'delete: no history row for the move';
  end if;

  select * into st from public.whatsapp_status();
  if not st.problem or st.failing_events <> 1 or st.phone <> '15550001111' then raise exception 'status: wrong %', row_to_json(st); end if;

  -- as agent
  perform set_config('request.jwt.claims', json_build_object('sub', agt, 'role', 'authenticated')::text, true);
  failed := false;
  begin perform public.reorder_stages(ids); exception when others then failed := true; end;
  if not failed then raise exception 'agent: reorder allowed'; end if;
  failed := false;
  begin perform public.delete_stage(s_new); exception when others then failed := true; end;
  if not failed then raise exception 'agent: delete allowed'; end if;
  failed := false;
  begin perform public.whatsapp_status(); exception when others then failed := true; end;
  if not failed then raise exception 'agent: status allowed'; end if;

  raise exception 'PHASE6 OK';
end $$;
