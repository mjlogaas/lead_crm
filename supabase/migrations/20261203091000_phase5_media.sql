-- Phase 5: let staff retry a media download that failed (flow 5.5).
-- Marks the row pending and old enough that the next minute-sweep (whatsapp-webhook ?sweep=1) picks it up.
-- 'File too large' is final: retrying cannot help, so it is left alone.
create function public.retry_media(media_id uuid) returns void
language sql security definer set search_path = ''
as $$
  update public.media
  set status = 'pending', error = null, created_at = now() - interval '2 minutes'
  where id = media_id and status = 'failed' and coalesce(error, '') <> 'File too large'
    and (select private.is_active())
$$;

revoke execute on function public.retry_media(uuid) from public, anon;
grant execute on function public.retry_media(uuid) to authenticated;
