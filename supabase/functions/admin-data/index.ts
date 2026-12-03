// Admin-only data actions. delete_chat: removes a contact's chat for good (messages, media files, lead, notes).
// Called from the app with the signed-in admin's access token: supabase.functions.invoke('admin-data', { body }).
import { createClient } from 'npm:@supabase/supabase-js@2'

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
  auth: { persistSession: false, autoRefreshToken: false },
})

class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message)
  }
}

function json(status: number, body: unknown) {
  return new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } })
}

async function requireAdmin(req: Request) {
  const token = req.headers.get('Authorization')?.replace(/^Bearer /, '')
  if (!token) throw new HttpError(401, 'Not signed in.')
  const { data, error } = await db.auth.getUser(token)
  if (error || !data.user) throw new HttpError(401, 'Not signed in.')
  const { data: me } = await db.from('profiles').select('role, status').eq('id', data.user.id).single()
  if (!me || me.role !== 'admin' || me.status !== 'active') throw new HttpError(403, 'You do not have access.')
}

// Removes Storage files in batches of 100. Throws so nothing is deleted from the database while files remain.
async function removeFiles(keys: string[]) {
  for (let i = 0; i < keys.length; i += 100) {
    const { error } = await db.storage.from('media').remove(keys.slice(i, i + 100))
    if (error) throw new Error(`Storage remove failed: ${error.message}`)
  }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (req.method !== 'POST') return json(405, { error: 'Method not allowed.' })

  try {
    await requireAdmin(req)
    const body = await req.json().catch(() => ({}))
    if (body.action !== 'delete_chat') throw new HttpError(400, 'Unknown action.')

    const { data: conv } = await db.from('conversations').select('id, contact_id, contacts(phone)')
      .eq('id', String(body.conversation_id ?? '')).maybeSingle()
    if (!conv) throw new HttpError(404, 'Chat not found.')
    const phone = (conv.contacts as unknown as { phone: string }).phone
    if (String(body.phone ?? '').replace(/[\s+()-]/g, '') !== phone) throw new HttpError(400, 'The phone number does not match.')

    const { data: media, error } = await db.from('media').select('storage_key, messages!inner(conversation_id)')
      .eq('messages.conversation_id', conv.id).not('storage_key', 'is', null)
    if (error) throw error
    await removeFiles(media.map((m) => m.storage_key as string))

    // Cascades to the conversation, messages, media rows, lead, lead history and notes.
    const { error: delError } = await db.from('contacts').delete().eq('id', conv.contact_id)
    if (delError) throw delError
    return json(200, { ok: true })
  } catch (e) {
    if (e instanceof HttpError) return json(e.status, { error: e.message })
    console.error(e)
    return json(500, { error: 'Something went wrong.' })
  }
})
