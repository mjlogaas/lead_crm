// Sends a staff text reply through the WhatsApp Cloud API.
// Called from the app: supabase.functions.invoke('send-message', { body: { id, conversation_id, text } }).
// `id` is made by the browser, so the optimistic bubble and the stored row are the same message.
// Sending the same id again retries a failed message.
import { createClient } from 'npm:@supabase/supabase-js@2'

const GRAPH = 'https://graph.facebook.com/v21.0'
const WA_TOKEN = Deno.env.get('WA_TOKEN') ?? ''
const WA_PHONE_NUMBER_ID = Deno.env.get('WA_PHONE_NUMBER_ID') ?? ''
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
  auth: { persistSession: false, autoRefreshToken: false },
})

function json(status: number, body: unknown) {
  return new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } })
}

async function fail(id: string, error: string) {
  await db.from('messages').update({ status: 'failed', error }).eq('id', id)
  return json(502, { error })
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (req.method !== 'POST') return json(405, { error: 'Method not allowed.' })

  const token = req.headers.get('Authorization')?.replace(/^Bearer /, '')
  const { data: auth } = token ? await db.auth.getUser(token) : { data: { user: null } }
  if (!auth.user) return json(401, { error: 'Not signed in.' })
  const { data: me } = await db.from('profiles').select('id, status').eq('id', auth.user.id).single()
  if (me?.status !== 'active') return json(403, { error: 'You do not have access.' })

  const body = await req.json().catch(() => ({}))
  const id = String(body.id ?? '')
  const conversationId = String(body.conversation_id ?? '')
  const text = String(body.text ?? '').trim()
  if (!UUID.test(id) || !UUID.test(conversationId)) return json(400, { error: 'Bad request.' })
  if (!text || text.length > 4096) return json(400, { error: 'Message must be 1 to 4096 characters.' })

  const { data: conv } = await db.from('conversations').select('id, window_expires_at, contacts(phone)')
    .eq('id', conversationId).single()
  if (!conv) return json(404, { error: 'Chat not found.' })
  if (!conv.window_expires_at || new Date(conv.window_expires_at) <= new Date()) {
    return json(409, { error: 'The 24-hour reply window has closed.', code: 'window_closed' })
  }

  const { data: existing } = await db.from('messages').select('id, conversation_id, direction, status').eq('id', id).maybeSingle()
  if (existing) {
    if (existing.conversation_id !== conversationId || existing.direction !== 'outbound') return json(400, { error: 'Bad request.' })
    if (existing.status !== 'failed') return json(200, { ok: true, status: existing.status }) // already sent or sending
    await db.from('messages').update({ status: 'sending', error: null }).eq('id', id)
  } else {
    const { error } = await db.from('messages').insert({
      id, conversation_id: conversationId, direction: 'outbound', type: 'text', text, status: 'sending', sender_id: me.id,
    })
    if (error) return json(500, { error: 'Could not save the message.' })
    await db.from('conversations').update({ last_message_at: new Date().toISOString() }).eq('id', conversationId)
  }

  if (!WA_TOKEN || !WA_PHONE_NUMBER_ID) return fail(id, 'WhatsApp is not connected yet.')

  const phone = (conv.contacts as unknown as { phone: string }).phone
  let res: Response
  try {
    res = await fetch(`${GRAPH}/${WA_PHONE_NUMBER_ID}/messages`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${WA_TOKEN}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ messaging_product: 'whatsapp', to: phone, type: 'text', text: { body: text } }),
    })
  } catch {
    return fail(id, 'Could not reach WhatsApp.')
  }
  const out = await res.json().catch(() => ({}))
  if (!res.ok) {
    const e = out?.error
    return fail(id, e?.error_data?.details ?? e?.message ?? `WhatsApp error ${res.status}`)
  }

  // shortcut: a status webhook that arrives before this update finds no wa_message_id and is dropped; rare, Meta sends later statuses too.
  await db.from('messages').update({ wa_message_id: out.messages?.[0]?.id ?? null, status: 'sent' })
    .eq('id', id).eq('status', 'sending')
  return json(200, { ok: true, status: 'sent' })
})
