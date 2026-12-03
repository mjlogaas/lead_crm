// Admin-only user management: invite, resend invite, change role, deactivate, reactivate, send password reset.
// Called from the app with the signed-in admin's access token: supabase.functions.invoke('admin-users', { body }).
import { createClient } from 'npm:@supabase/supabase-js@2'

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
  auth: { persistSession: false, autoRefreshToken: false },
})

const BAN_FOREVER = '876000h' // ~100 years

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
  const { data, error } = await admin.auth.getUser(token)
  if (error || !data.user) throw new HttpError(401, 'Not signed in.')
  const { data: me } = await admin.from('profiles').select('id, role, status').eq('id', data.user.id).single()
  if (!me || me.role !== 'admin' || me.status !== 'active') throw new HttpError(403, 'You do not have access.')
  return token
}

// Acts as the signed-in admin, so the lead history names them instead of "System".
function asUser(token: string) {
  return createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  })
}

async function getProfile(userId: string) {
  if (!userId) throw new HttpError(400, 'user_id is required.')
  const { data } = await admin.from('profiles').select('*').eq('id', userId).single()
  if (!data) throw new HttpError(404, 'User not found.')
  return data
}

// True when another active admin would remain after `userId` stops being one.
async function otherActiveAdminExists(userId: string) {
  const { count } = await admin
    .from('profiles')
    .select('id', { count: 'exact', head: true })
    .eq('role', 'admin')
    .eq('status', 'active')
    .neq('id', userId)
  return (count ?? 0) > 0
}

function redirectBase(req: Request) {
  // The Auth server only accepts URLs on its allow list, so the Origin header cannot redirect anywhere else.
  return req.headers.get('Origin') ?? Deno.env.get('SITE_URL') ?? ''
}

async function check<T extends { error: unknown }>(p: Promise<T>) {
  const res = await p
  if (res.error) throw new HttpError(400, (res.error as { message?: string }).message ?? 'Request failed.')
  return res
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (req.method !== 'POST') return json(405, { error: 'Method not allowed.' })

  try {
    const token = await requireAdmin(req)
    const body = await req.json().catch(() => ({}))
    const base = redirectBase(req)

    switch (body.action) {
      case 'invite': {
        const email = String(body.email ?? '').trim().toLowerCase()
        const name = String(body.name ?? '').trim()
        const role = body.role === 'admin' ? 'admin' : 'agent'
        if (!email || !name) throw new HttpError(400, 'Name and email are required.')
        const { data: existing } = await admin.from('profiles').select('id').eq('email', email).maybeSingle()
        if (existing) throw new HttpError(409, 'A user with this email already exists.')
        const { data } = await check(
          admin.auth.admin.inviteUserByEmail(email, { data: { name }, redirectTo: `${base}/invite` }),
        )
        await check(admin.from('profiles').insert({ id: data.user.id, name, email, role, status: 'invited' }))
        return json(200, { ok: true, user_id: data.user.id })
      }

      case 'resend_invite': {
        const p = await getProfile(body.user_id)
        if (p.status !== 'invited') throw new HttpError(400, 'This user has already accepted the invite.')
        await check(admin.auth.admin.inviteUserByEmail(p.email, { data: { name: p.name }, redirectTo: `${base}/invite` }))
        return json(200, { ok: true })
      }

      case 'set_role': {
        const p = await getProfile(body.user_id)
        const role = body.role === 'admin' ? 'admin' : 'agent'
        if (p.role === 'admin' && role === 'agent' && p.status === 'active' && !(await otherActiveAdminExists(p.id))) {
          throw new HttpError(400, 'At least one admin is required.')
        }
        await check(admin.from('profiles').update({ role }).eq('id', p.id))
        return json(200, { ok: true })
      }

      case 'deactivate': {
        const p = await getProfile(body.user_id)
        if (p.role === 'admin' && p.status === 'active' && !(await otherActiveAdminExists(p.id))) {
          throw new HttpError(400, 'At least one admin is required.')
        }
        // reassign_to present: move this user's leads first (null = Unassigned). Absent: leads keep their owner.
        if ('reassign_to' in body) {
          const to = body.reassign_to ? String(body.reassign_to) : null
          if (to) {
            const { data: t } = await admin.from('profiles').select('status').eq('id', to).maybeSingle()
            if (!t || t.status !== 'active' || to === p.id) throw new HttpError(400, 'Choose an active agent.')
          }
          await check(asUser(token).from('leads').update({ owner_id: to, updated_at: new Date().toISOString() }).eq('owner_id', p.id))
        }
        await check(admin.auth.admin.updateUserById(p.id, { ban_duration: BAN_FOREVER }))
        await check(admin.from('profiles').update({ status: 'disabled' }).eq('id', p.id))
        await check(admin.rpc('end_user_sessions', { target: p.id }))
        return json(200, { ok: true })
      }

      case 'reactivate': {
        const p = await getProfile(body.user_id)
        const { data } = await check(admin.auth.admin.updateUserById(p.id, { ban_duration: 'none' }))
        const status = data.user.last_sign_in_at ? 'active' : 'invited'
        await check(admin.from('profiles').update({ status }).eq('id', p.id))
        return json(200, { ok: true, status })
      }

      case 'send_reset': {
        const p = await getProfile(body.user_id)
        await check(admin.auth.resetPasswordForEmail(p.email, { redirectTo: `${base}/reset-password` }))
        return json(200, { ok: true })
      }

      default:
        throw new HttpError(400, 'Unknown action.')
    }
  } catch (e) {
    if (e instanceof HttpError) return json(e.status, { error: e.message })
    console.error(e)
    return json(500, { error: 'Something went wrong.' })
  }
})
