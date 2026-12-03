// Admin > Users (flows 6.1-6.5): list, add, role change, deactivate with lead reassignment, reactivate, password reset.
import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { supabase, type Profile, type Role } from '../lib/supabase'
import { useAuth } from '../auth/AuthProvider'
import { initials } from '../components/AppShell'
import { IconAlert } from '../components/icons'
import { useIsMobile } from '../lib/useIsMobile'
import { dateTime } from '../lib/time'
import { Dialog, DialogActions, callAdmin, cancelBtn, useToast } from './Dialog'

const STATUS: Record<Profile['status'], [string, string]> = {
  active: ['ok', 'Active'],
  invited: ['inv', 'Invited'],
  disabled: ['off', 'Disabled'],
}

type Ask =
  | { kind: 'add' }
  | { kind: 'role'; user: Profile; role: Role }
  | { kind: 'deactivate'; user: Profile; leads: number }

function ErrorLine({ text }: { text: string | null }) {
  return text ? <div className="alert" role="alert"><IconAlert /><span>{text}</span></div> : null
}

function AddUser({ onDone, onClose }: { onDone: (email: string) => void; onClose: () => void }) {
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [role, setRole] = useState<Role>('agent')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  async function submit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    const err = await callAdmin('admin-users', { action: 'invite', name: name.trim(), email: email.trim(), role })
    setBusy(false)
    if (err) return setError(err)
    onDone(email.trim())
  }
  return (
    <Dialog title="Add user" onClose={onClose}>
      <form onSubmit={submit} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div className="field">
          <label className="label" htmlFor="inv-name">Name</label>
          <input className="input" id="inv-name" required value={name} onChange={(e) => setName(e.target.value)} />
        </div>
        <div className="field">
          <label className="label" htmlFor="inv-email">Email</label>
          <input className="input" id="inv-email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
        </div>
        <div className="field">
          <label className="label" htmlFor="inv-role">Role</label>
          <select className="select" id="inv-role" value={role} onChange={(e) => setRole(e.target.value as Role)}>
            <option value="agent">Agent</option>
            <option value="admin">Admin</option>
          </select>
        </div>
        <ErrorLine text={error} />
        <DialogActions>
          <button className="btn btn-ghost" type="button" style={cancelBtn} onClick={onClose}>Cancel</button>
          <button className="btn btn-primary" type="submit" style={cancelBtn} disabled={busy}>{busy ? 'Sending...' : 'Send invite'}</button>
        </DialogActions>
      </form>
    </Dialog>
  )
}

export default function UsersPage() {
  const { profile: me } = useAuth()
  const mobile = useIsMobile()
  const toast = useToast()
  const [users, setUsers] = useState<Profile[]>([])
  const [ask, setAsk] = useState<Ask | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [reassign, setReassign] = useState('') // '' = Unassigned

  const load = useCallback(async () => {
    const { data } = await supabase.from('profiles').select('*').order('created_at')
    setUsers((data as Profile[]) ?? [])
  }, [])
  useEffect(() => { load() }, [load])

  const close = useCallback(() => { setAsk(null); setError(null) }, [])

  async function run(body: Record<string, unknown>, done: string, keepOpen = false) {
    setBusy(true)
    setError(null)
    const err = await callAdmin('admin-users', body)
    setBusy(false)
    if (err) {
      if (keepOpen) setError(err)
      else toast.show(err)
      return
    }
    toast.show(done)
    close()
    load()
  }

  async function askDeactivate(user: Profile) {
    const { count } = await supabase.from('leads').select('id', { count: 'exact', head: true }).eq('owner_id', user.id)
    setReassign('')
    setAsk({ kind: 'deactivate', user, leads: count ?? 0 })
  }

  const actions = (u: Profile) => (
    <>
      {u.status === 'invited' && (
        <button type="button" className="sm-btn" onClick={() => run({ action: 'resend_invite', user_id: u.id }, `Invite sent to ${u.email}.`)}>Resend invite</button>
      )}
      {u.status === 'active' && (
        <button type="button" className="sm-btn" onClick={() => run({ action: 'send_reset', user_id: u.id }, 'Reset link sent.')}>Send password reset</button>
      )}
      {u.status === 'disabled'
        ? <button type="button" className="sm-btn" onClick={() => run({ action: 'reactivate', user_id: u.id }, `${u.name} can sign in again.`)}>Reactivate</button>
        : u.id !== me?.id && <button type="button" className="sm-btn" style={{ color: 'var(--danger)' }} onClick={() => askDeactivate(u)}>Deactivate</button>}
    </>
  )

  const roleSelect = (u: Profile) => (
    <select className="select" aria-label={`Role for ${u.name}`} value={u.role} style={{ height: 36, width: 'auto' }}
      disabled={u.id === me?.id} title={u.id === me?.id ? 'You cannot change your own role.' : undefined}
      onChange={(e) => setAsk({ kind: 'role', user: u, role: e.target.value as Role })}>
      <option value="agent">Agent</option>
      <option value="admin">Admin</option>
    </select>
  )

  const others = ask?.kind === 'deactivate' ? users.filter((u) => u.status === 'active' && u.id !== ask.user.id) : []

  return (
    <>
      <div className="toolbar">
        <h1 className="h1" style={{ fontSize: mobile ? 24 : 32, lineHeight: mobile ? '32px' : '40px', margin: 0 }}>Users</h1>
        <span className="help">{users.length} people</span>
        <button type="button" className="btn btn-primary" style={{ width: 'auto', height: 44, padding: '0 20px' }} onClick={() => setAsk({ kind: 'add' })}>Add user</button>
      </div>

      {mobile ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {users.map((u) => (
            <div className="ucard" key={u.id}>
              <div className="ucard-top">
                <span className={`avatar ${u.status === 'disabled' ? 'off' : ''}`} aria-hidden="true">{initials(u.name)}</span>
                <div className="who"><span style={{ fontWeight: 500 }}>{u.name}</span><span className="help">{u.email}</span></div>
                <span className={`st ${STATUS[u.status][0]}`}>{STATUS[u.status][1]}</span>
              </div>
              <div className="ucard-foot">{roleSelect(u)}{actions(u)}</div>
            </div>
          ))}
        </div>
      ) : (
        <div className="tbl-wrap">
          <table className="tbl">
            <thead><tr><th>Name</th><th>Email</th><th>Role</th><th>Status</th><th>Last active</th><th><span className="sr-only">Actions</span></th></tr></thead>
            <tbody>
              {users.map((u) => (
                <tr key={u.id}>
                  <td><span className="uname"><span className={`avatar ${u.status === 'disabled' ? 'off' : ''}`} aria-hidden="true">{initials(u.name)}</span>{u.name}</span></td>
                  <td className="muted">{u.email}</td>
                  <td>{roleSelect(u)}</td>
                  <td><span className={`st ${STATUS[u.status][0]}`}>{STATUS[u.status][1]}</span></td>
                  <td className="muted">{u.last_active ? dateTime(u.last_active) : 'Never'}</td>
                  <td><span style={{ display: 'inline-flex', gap: 6 }}>{actions(u)}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {ask?.kind === 'add' && <AddUser onClose={close} onDone={(email) => { toast.show(`Invite sent to ${email}.`); close(); load() }} />}

      {ask?.kind === 'role' && (
        <Dialog title="Change role" onClose={close}>
          <p style={{ margin: 0 }}>
            {ask.role === 'admin'
              ? `${ask.user.name} will gain access to Admin settings: users, pipeline stages, WhatsApp and data.`
              : `${ask.user.name} will lose access to Admin settings.`}
          </p>
          <ErrorLine text={error} />
          <DialogActions>
            <button className="btn btn-ghost" type="button" style={cancelBtn} onClick={close}>Cancel</button>
            <button className="btn btn-primary" type="button" style={cancelBtn} disabled={busy}
              onClick={() => run({ action: 'set_role', user_id: ask.user.id, role: ask.role }, `${ask.user.name} is now ${ask.role === 'admin' ? 'an admin' : 'an agent'}.`, true)}>
              {ask.role === 'admin' ? 'Make admin' : 'Make agent'}
            </button>
          </DialogActions>
        </Dialog>
      )}

      {ask?.kind === 'deactivate' && (
        <Dialog title={`Deactivate ${ask.user.name}?`} onClose={close}>
          <p style={{ margin: 0 }}>{ask.user.name} will be signed out and cannot sign in. Their chats and leads stay in the CRM.</p>
          {ask.leads > 0 && (
            <div className="field">
              <label className="label" htmlFor="reassign">{ask.leads === 1 ? '1 lead is' : `${ask.leads} leads are`} assigned to {ask.user.name}. Move to:</label>
              <select className="select" id="reassign" value={reassign} onChange={(e) => setReassign(e.target.value)}>
                <option value="">Unassigned</option>
                {others.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
              </select>
            </div>
          )}
          <ErrorLine text={error} />
          <DialogActions>
            <button className="btn btn-ghost" type="button" style={cancelBtn} onClick={close}>Cancel</button>
            <button className="btn btn-danger" type="button" style={cancelBtn} disabled={busy}
              onClick={() => run({ action: 'deactivate', user_id: ask.user.id, ...(ask.leads > 0 ? { reassign_to: reassign || null } : {}) }, `${ask.user.name} is deactivated.`, true)}>
              {busy ? 'Deactivating...' : 'Deactivate'}
            </button>
          </DialogActions>
        </Dialog>
      )}
      {toast.node}
    </>
  )
}
