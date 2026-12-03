import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import type { Session } from '@supabase/supabase-js'
import { supabase, type Profile } from '../lib/supabase'

// Set when the session ends without the user signing out (expiry, deactivation), so sign-in can explain why.
export const SESSION_ENDED_KEY = 'crm.sessionEnded'

type AuthState = {
  loading: boolean
  session: Session | null
  profile: Profile | null
  signOut: () => Promise<void>
  refreshProfile: () => Promise<void>
}

const AuthContext = createContext<AuthState | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [profile, setProfile] = useState<Profile | null>(null)
  const [loading, setLoading] = useState(true)
  const manualSignOut = useRef(false)
  const hadSession = useRef(false)

  const loadProfile = useCallback(async (s: Session | null) => {
    if (!s) {
      setProfile(null)
      return
    }
    const { data } = await supabase.from('profiles').select('*').eq('id', s.user.id).maybeSingle()
    // No profile (not created by an admin) or disabled: this account has no access.
    if (!data || data.status === 'disabled') {
      sessionStorage.setItem(SESSION_ENDED_KEY, '1')
      manualSignOut.current = true
      await supabase.auth.signOut({ scope: 'local' })
      return
    }
    setProfile(data as Profile)
  }, [])

  useEffect(() => {
    const { data: sub } = supabase.auth.onAuthStateChange((event, s) => {
      if (event === 'SIGNED_OUT' && hadSession.current && !manualSignOut.current) {
        sessionStorage.setItem(SESSION_ENDED_KEY, '1')
      }
      if (event === 'SIGNED_OUT') manualSignOut.current = false
      hadSession.current = !!s
      setSession(s)
      // Defer: calling Supabase inside this callback can deadlock the auth client.
      setTimeout(() => {
        if (event === 'TOKEN_REFRESHED') return
        loadProfile(s).finally(() => setLoading(false))
      }, 0)
    })
    return () => sub.subscription.unsubscribe()
  }, [loadProfile])

  // Re-check access when the tab regains focus, so a deactivated user is sent out promptly.
  useEffect(() => {
    const onFocus = () => {
      if (document.visibilityState === 'visible' && session) loadProfile(session)
    }
    document.addEventListener('visibilitychange', onFocus)
    return () => document.removeEventListener('visibilitychange', onFocus)
  }, [session, loadProfile])

  const signOut = useCallback(async () => {
    manualSignOut.current = true
    await supabase.auth.signOut()
  }, [])

  const refreshProfile = useCallback(() => loadProfile(session), [session, loadProfile])

  return (
    <AuthContext.Provider value={{ loading, session, profile, signOut, refreshProfile }}>{children}</AuthContext.Provider>
  )
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider')
  return ctx
}
