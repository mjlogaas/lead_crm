import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { supabase, type Profile, type Role } from '../lib/supabase'
import { initials } from '../components/AppShell'
import { IconAlert } from '../components/icons'

const STATUS: Record<Profile['status'], [string, string]> = {
  active: ['ok', 'Active'],
  invited: ['inv', 'Invited'],
  disabled: ['off', 'Disabled'],
}

async function adminAction(body: Record<string, unknown>) {
  const { data, error } = await supabase.functions.invoke('admin-users', { body })
  if (error) {
    // The function returns { error } with a readable message; surface it when present.
    const msg = await (error as { context?: Response }).context?.json?.().then((j: { error?: string }) => j.error).catch(() => null)
    return msg ?? 'Something went wrong.'
  }
  return (data as { error?: string })?.error ?? null
}

// Phase 1 slice of Admin > Users: list and invite. Role changes, deactivation and reset dialogs come in Phase 6.
export default function AdminUsers() {
  const [users, setUsers] = useState<Profile[]>([])
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [role, setRole] = useState<Role>('agent')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  const load = useCallback(async () => {
    const { data } = await supabase.from('profiles').select('*').order('created_at')
    setUsers((data as Profile[]) ?? [])
  }, [])
  useEffect(() => { load() }, [load])

  async function invite(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    setNotice(null)
    const err = await adminAction({ action: 'invite', name: name.trim(), email: email.trim(), role })
    setBusy(false)
    if (err) return setError(err)
    setNotice(`Invite sent to ${email.trim()}.`)
    setName('')
    setEmail('')
    setRole('agent')
    load()
  }

  return (
    <section className="pane app-pane" aria-label="Users" style={{ overflow: 'auto' }}>
      <div className="list-head"><h1 className="h2">Users</h1><span className="help">{users.length} people</span></div>

      <form onSubmit={invite} style={{ display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'flex-end', padding: '0 20px 16px' }} aria-label="Invite a user">
        <div className="field" style={{ flex: '1 1 180px' }}>
          <label className="label" htmlFor="inv-name">Name</label>
          <input className="input" id="inv-name" required value={name} onChange={(e) => setName(e.target.value)} />
        </div>
        <div className="field" style={{ flex: '1 1 220px' }}>
          <label className="label" htmlFor="inv-email">Email</label>
          <input className="input" id="inv-email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
        </div>
        <div className="field" style={{ flex: '0 1 140px' }}>
          <label className="label" htmlFor="inv-role">Role</label>
          <select className="select" id="inv-role" style={{ height: 48 }} value={role} onChange={(e) => setRole(e.target.value as Role)}>
            <option value="agent">Agent</option>
            <option value="admin">Admin</option>
          </select>
        </div>
        <button className="btn btn-primary" type="submit" disabled={busy} style={{ width: 'auto', padding: '0 24px' }}>{busy ? 'Sending...' : 'Send invite'}</button>
      </form>
      {error && <div className="alert" role="alert" style={{ margin: '0 20px 16px' }}><IconAlert /><span>{error}</span></div>}
      {notice && <div className="alert alert-info" role="status" style={{ margin: '0 20px 16px' }}><span>{notice}</span></div>}

      <div className="tbl-wrap">
        <table className="tbl">
          <thead><tr><th>Name</th><th>Email</th><th>Role</th><th>Status</th><th>Last active</th></tr></thead>
          <tbody>
            {users.map((u) => (
              <tr key={u.id}>
                <td><span className="uname"><span className={`avatar ${u.status === 'disabled' ? 'off' : ''}`} aria-hidden="true">{initials(u.name)}</span>{u.name}</span></td>
                <td className="muted">{u.email}</td>
                <td>{u.role === 'admin' ? 'Admin' : 'Agent'}</td>
                <td><span className={`st ${STATUS[u.status][0]}`}>{STATUS[u.status][1]}</span></td>
                <td className="muted">{u.last_active ? new Date(u.last_active).toLocaleString() : 'Never'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  )
}
