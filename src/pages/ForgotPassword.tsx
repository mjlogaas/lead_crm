import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { AuthLayout } from '../components/AuthLayout'
import { IconBack, IconMail } from '../components/icons'

// Flow 1.3, steps 1-2. Always shows the same message, so it never reveals whether an account exists.
export default function ForgotPassword() {
  const [email, setEmail] = useState('')
  const [sent, setSent] = useState(false)
  const [busy, setBusy] = useState(false)

  async function submit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo: `${window.location.origin}/reset-password` })
    setBusy(false)
    setSent(true)
  }

  const back = (
    <Link className="link" to="/sign-in" style={{ display: 'inline-flex', alignItems: 'center', gap: 6, alignSelf: 'flex-start', textDecoration: 'none', minHeight: 44 }}>
      <IconBack />Back to sign in
    </Link>
  )

  return (
    <AuthLayout asideFirst>
      {sent ? (
        <div className="card" role="status" aria-labelledby="fs-title">
          <div className="badge-ic brand"><IconMail /></div>
          <div className="head">
            <h1 className="h1" id="fs-title">Check your email</h1>
            <p className="sub">If this email has an account, we sent a reset link.</p>
          </div>
          <Link className="btn btn-ghost" to="/sign-in">Back to sign in</Link>
          <div className="foot"><button className="link" type="button" style={{ background: 'none', border: 0, font: 'inherit', cursor: 'pointer' }} onClick={() => setSent(false)}>Use a different email</button></div>
        </div>
      ) : (
        <form className="card" aria-labelledby="fp-title" onSubmit={submit}>
          {back}
          <div className="head">
            <h1 className="h1" id="fp-title">Reset password</h1>
            <p className="sub">Enter your email and we will send you a reset link.</p>
          </div>
          <div className="field">
            <label className="label" htmlFor="email">Email</label>
            <input className="input" id="email" type="email" autoComplete="email" placeholder="name@company.com" required value={email} onChange={(e) => setEmail(e.target.value)} />
          </div>
          <button className="btn btn-primary" type="submit" disabled={busy}>{busy ? 'Sending...' : 'Send reset link'}</button>
        </form>
      )}
    </AuthLayout>
  )
}
