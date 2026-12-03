// WhatsApp Cloud API webhook.
// GET: Meta's verify handshake. POST: check X-Hub-Signature-256, store the raw event, answer 200 fast,
// then process it in the background. POST ?sweep=1 (pg_cron, every minute): retry leftovers.
import { createClient } from 'npm:@supabase/supabase-js@2'

const GRAPH = 'https://graph.facebook.com/v21.0'
const MAX_MEDIA_BYTES = 20 * 1024 * 1024 // the whole file is held in memory while it uploads
const WA_TOKEN = Deno.env.get('WA_TOKEN') ?? ''
const WA_APP_SECRET = Deno.env.get('WA_APP_SECRET') ?? ''
const WA_VERIFY_TOKEN = Deno.env.get('WA_VERIFY_TOKEN') ?? ''

const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
  auth: { persistSession: false, autoRefreshToken: false },
})

type NewMedia = { media_id: string; wa_media_id: string; conversation_id: string }

const enc = new TextEncoder()

async function validSignature(body: string, header: string | null) {
  if (!WA_APP_SECRET || !header?.startsWith('sha256=')) return false
  const key = await crypto.subtle.importKey('raw', enc.encode(WA_APP_SECRET), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  const mac = new Uint8Array(await crypto.subtle.sign('HMAC', key, enc.encode(body)))
  const expected = Array.from(mac, (b) => b.toString(16).padStart(2, '0')).join('')
  const given = header.slice(7).toLowerCase()
  if (given.length !== expected.length) return false
  let diff = 0
  for (let i = 0; i < expected.length; i++) diff |= expected.charCodeAt(i) ^ given.charCodeAt(i) // constant time
  return diff === 0
}

// WhatsApp media URLs expire within minutes, so download right away.
async function storeMedia(m: NewMedia) {
  try {
    const meta = await fetch(`${GRAPH}/${m.wa_media_id}`, { headers: { Authorization: `Bearer ${WA_TOKEN}` } })
    if (!meta.ok) throw new Error(`media lookup ${meta.status}`)
    const { url, mime_type, file_size } = await meta.json()
    if (file_size > MAX_MEDIA_BYTES) { // final: the app shows no Retry for this exact text
      await db.from('media').update({ status: 'failed', error: 'File too large' }).eq('id', m.media_id)
      return
    }
    const file = await fetch(url, { headers: { Authorization: `Bearer ${WA_TOKEN}` } })
    if (!file.ok) throw new Error(`media download ${file.status}`)
    const key = `${m.conversation_id}/${m.media_id}`
    const { error } = await db.storage.from('media').upload(key, await file.arrayBuffer(), { contentType: mime_type, upsert: true })
    if (error) throw error
    await db.from('media').update({ status: 'stored', storage_key: key, mime_type, size: file_size, error: null }).eq('id', m.media_id)
  } catch (e) {
    console.error('media', m.media_id, e)
    await db.from('media').update({ status: 'failed', error: String((e as Error).message ?? e) }).eq('id', m.media_id)
  }
}

async function processEvent(id: number) {
  const { data, error } = await db.rpc('process_webhook_event', { event_id: id })
  if (error) return console.error('process', id, error)
  for (const m of (data ?? []) as NewMedia[]) await storeMedia(m)
}

// Retries events and media left behind (e.g. the function stopped before background work finished).
async function sweep() {
  const old = new Date(Date.now() - 60_000).toISOString()
  const { data: events } = await db.from('webhook_events').select('id')
    .is('processed_at', null).lt('received_at', old).lt('attempts', 10).order('id').limit(50)
  for (const e of events ?? []) await processEvent(e.id)

  const { data: media } = await db.from('media').select('id, wa_media_id, created_at, messages(conversation_id)')
    .eq('status', 'pending').lt('created_at', old).limit(20)
  for (const m of media ?? []) {
    const conversation_id = (m.messages as unknown as { conversation_id: string }).conversation_id
    await storeMedia({ media_id: m.id, wa_media_id: m.wa_media_id, conversation_id })
  }
}

Deno.serve(async (req) => {
  const url = new URL(req.url)

  if (req.method === 'GET') {
    const ok = url.searchParams.get('hub.mode') === 'subscribe' && WA_VERIFY_TOKEN !== '' &&
      url.searchParams.get('hub.verify_token') === WA_VERIFY_TOKEN
    return ok ? new Response(url.searchParams.get('hub.challenge') ?? '') : new Response('Forbidden', { status: 403 })
  }
  if (req.method !== 'POST') return new Response('Method not allowed', { status: 405 })

  if (url.searchParams.get('sweep') === '1') {
    // shortcut: unauthenticated; it only retries pending work, so a stray call is harmless. Add a shared secret if abused.
    await sweep()
    return new Response('ok')
  }

  const body = await req.text()
  if (!(await validSignature(body, req.headers.get('X-Hub-Signature-256')))) {
    return new Response('Invalid signature', { status: 401 })
  }

  let payload: unknown
  try {
    payload = JSON.parse(body)
  } catch {
    return new Response('Bad JSON', { status: 400 })
  }
  const { data, error } = await db.from('webhook_events').insert({ payload }).select('id').single()
  if (error) {
    console.error('store event', error)
    return new Response('Store failed', { status: 500 }) // Meta retries
  }

  EdgeRuntime.waitUntil(processEvent(data.id))
  return new Response('ok')
})
