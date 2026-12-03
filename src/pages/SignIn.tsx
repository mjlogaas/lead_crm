import { useEffect, useState, type FormEvent } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { SESSION_ENDED_KEY, useAuth } from '../auth/AuthProvider'
import { AuthLayout } from '../components/AuthLayout'
import { PasswordField } from '../components/PasswordField'
import { IconAlert, IconClock, IconLock } from '../components/icons'

type Problem = 'credentials' | 'disabled' | 'locked' | 'other' | null

// Flow 1.2 (sign in) and 1.5 (session ended).
export default function SignIn() {
  const { session, profile, loading } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const from = (location.state as { from?: string } | null)?.from ?? '/'

  const [ended] = useState(() => sessionStorage.getItem(SESSION_ENDED_KEY) === '1')
  useEffect(() => sessionStorage.removeItem(SESSION_ENDED_KEY), [])

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [problem, setProblem] = useState<Problem>(null)
  const [busy, setBusy] = useState(false)

  if (!loading && session && profile?.status === 'active') return <Navigate to={from} replace />

  async function submit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setProblem(null)
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password })
    setBusy(false)
    if (!error) return navigate(from, { replace: true })
    if (error.code === 'user_banned') setProblem('disabled')
    else if (error.status === 429 || error.code === 'over_request_rate_limit') setProblem('locked')
    else if (error.code === 'invalid_credentials' || error.status === 400) setProblem('credentials')
    else setProblem('other')
  }

  return (
    <AuthLayout>
      <form className="card" aria-labelledby="signin-title" onSubmit={submit}>
        {ended && !problem && (
          <div className="alert alert-info" role="status">
            <IconClock />
            <span><strong>Your session ended.</strong> Please sign in again. Your unsent reply is saved on this device.</span>
          </div>
        )}
        <div className="head">
          <h1 className="h1" id="signin-title">{ended ? 'Sign in again' : 'Welcome back'}</h1>
          <p className="sub">{ended ? 'You will return to the page you had open.' : 'Sign in with the email your admin invited.'}</p>
        </div>
        {problem === 'credentials' && <div className="alert" role="alert"><IconAlert /><span>Email or password is incorrect.</span></div>}
        {problem === 'disabled' && <div className="alert" role="alert"><IconLock /><span>This account is disabled. Contact your admin.</span></div>}
        {problem === 'locked' && <div className="alert" role="alert"><IconClock /><span><strong>Too many attempts.</strong> Try again in a few minutes.</span></div>}
        {problem === 'other' && <div className="alert" role="alert"><IconAlert /><span>Could not sign in. Check your connection and try again.</span></div>}
        <div className="fields">
          <div className="field">
            <label className="label" htmlFor="email">Email</label>
            <input className={`input ${problem === 'credentials' ? 'is-error' : ''}`} id="email" type="email" autoComplete="email"
              placeholder="name@company.com" required value={email} onChange={(e) => setEmail(e.target.value)} aria-invalid={problem === 'credentials'} />
          </div>
          <div className="field">
            <label className="label" htmlFor="password">Password</label>
            <PasswordField id="password" autoComplete="current-password" required value={password}
              onChange={(e) => setPassword(e.target.value)} className={problem === 'credentials' ? 'is-error' : ''} aria-invalid={problem === 'credentials'} />
          </div>
        </div>
        <button className="btn btn-primary" type="submit" disabled={busy}>{busy ? 'Signing in...' : 'Sign in'}</button>
        <div className="foot"><Link className="link" to="/forgot-password">Forgot password?</Link></div>
      </form>
    </AuthLayout>
  )
}
