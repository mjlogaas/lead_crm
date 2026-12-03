import { useState, type FormEvent, type ReactNode } from 'react'
import { PasswordField } from './PasswordField'
import { IconAlert, IconCheck } from './icons'

export const MIN_PASSWORD = 8

// Shared by Accept invite and Reset password: password + confirm, inline rules, nothing saved on error.
export function SetPasswordForm({ title, sub, email, submitLabel, onSubmit }: {
  title: ReactNode
  sub: string
  email?: string
  submitLabel: string
  onSubmit: (password: string) => Promise<string | null> // returns an error message or null
}) {
  const [pw1, setPw1] = useState('')
  const [pw2, setPw2] = useState('')
  const [tried, setTried] = useState(false)
  const [busy, setBusy] = useState(false)
  const [serverError, setServerError] = useState<string | null>(null)

  const longEnough = pw1.length >= MIN_PASSWORD
  const mismatch = tried && pw1 !== pw2

  async function submit(e: FormEvent) {
    e.preventDefault()
    setTried(true)
    setServerError(null)
    if (!longEnough || pw1 !== pw2) return
    setBusy(true)
    const err = await onSubmit(pw1)
    setBusy(false)
    if (err) setServerError(err)
  }

  return (
    <form className="card" aria-labelledby="pw-title" onSubmit={submit} noValidate>
      <div className="head">
        <h1 className="h1" id="pw-title">{title}</h1>
        <p className="sub">{sub}</p>
      </div>
      {serverError && <div className="alert" role="alert"><IconAlert /><span>{serverError}</span></div>}
      <div className="fields">
        {email && (
          <div className="field">
            <label className="label" htmlFor="email">Email</label>
            <input className="input" id="email" type="email" value={email} readOnly />
          </div>
        )}
        <div className="field">
          <label className="label" htmlFor="pw1">{email ? 'Password' : 'New password'}</label>
          <PasswordField id="pw1" autoComplete="new-password" value={pw1} onChange={(e) => setPw1(e.target.value)}
            aria-describedby="pw-rules" aria-invalid={tried && !longEnough} className={tried && !longEnough ? 'is-error' : ''} />
          <ul className="rules" id="pw-rules">
            <li className={longEnough ? 'ok' : ''}>{longEnough && <IconCheck />}At least {MIN_PASSWORD} characters</li>
          </ul>
        </div>
        <div className="field">
          <label className="label" htmlFor="pw2">Confirm password</label>
          <input className={`input ${mismatch ? 'is-error' : ''}`} id="pw2" type="password" autoComplete="new-password"
            value={pw2} onChange={(e) => setPw2(e.target.value)} aria-invalid={mismatch} aria-describedby={mismatch ? 'pw2-err' : undefined} />
          {mismatch && <span className="field-error" id="pw2-err"><IconAlert />Passwords do not match.</span>}
        </div>
      </div>
      <button className="btn btn-primary" type="submit" disabled={busy}>{busy ? 'Saving...' : submitLabel}</button>
    </form>
  )
}
