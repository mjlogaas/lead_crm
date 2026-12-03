// Nightly retention purge, called by the pg_cron job 'purge-data'. Deletes messages (and their media files)
// older than settings.retention_days. Contacts, leads and notes stay. Does nothing when retention is null (keep forever).
// No auth: it can only enforce the retention the admin set, so a stray call does no harm.
import { createClient } from 'npm:@supabase/supabase-js@2'

const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
  auth: { persistSession: false, autoRefreshToken: false },
})

const BATCH = 500
const MAX_LOOPS = 20 // shortcut: at most 10,000 messages a night; the next night continues.

Deno.serve(async (req) => {
  if (req.method !== 'POST') return new Response('Method not allowed', { status: 405 })
  try {
    const { data: settings } = await db.from('settings').select('retention_days').single()
    const days = settings?.retention_days
    if (!days) return Response.json({ ok: true, deleted: 0 })
    const cutoff = new Date(Date.now() - days * 86_400_000).toISOString()

    let deleted = 0
    for (let n = 0; n < MAX_LOOPS; n++) {
      const { data: msgs, error } = await db.from('messages').select('id, media(storage_key)')
        .lt('created_at', cutoff).limit(BATCH)
      if (error) throw error
      if (!msgs.length) break
      const keys = msgs.flatMap((m) => (m.media as { storage_key: string | null }[]).map((x) => x.storage_key).filter(Boolean)) as string[]
      for (let i = 0; i < keys.length; i += 100) {
        const { error: rmError } = await db.storage.from('media').remove(keys.slice(i, i + 100))
        if (rmError) throw rmError // keep the rows so the files are retried tomorrow
      }
      const { error: delError } = await db.from('messages').delete().in('id', msgs.map((m) => m.id))
      if (delError) throw delError
      deleted += msgs.length
    }
    return Response.json({ ok: true, deleted })
  } catch (e) {
    console.error(e)
    return Response.json({ ok: false }, { status: 500 })
  }
})
