import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL
const key = import.meta.env.VITE_SUPABASE_ANON_KEY
if (!url || !key) throw new Error('Missing VITE_SUPABASE_URL or VITE_SUPABASE_ANON_KEY')

// Read the email-link result (invite, recovery or an error) before supabase-js consumes and clears the URL hash.
function readAuthRedirect() {
  const params = new URLSearchParams(window.location.hash.slice(1))
  new URLSearchParams(window.location.search).forEach((v, k) => params.set(k, v))
  return {
    type: params.get('type'), // 'invite' | 'recovery' | 'signup' | 'magiclink' | null
    error: params.get('error_code') ?? params.get('error'),
  }
}
export const authRedirect = readAuthRedirect()

export const supabase = createClient(url, key)

export type Role = 'admin' | 'agent'
export type Status = 'invited' | 'active' | 'disabled'
export type Profile = {
  id: string
  name: string
  email: string
  role: Role
  status: Status
  last_active: string | null
  created_at: string
}
