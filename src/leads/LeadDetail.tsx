// Lead detail: stage, owner, notes and history.
// variant "drawer" = pipeline side panel, "page" = mobile full screen, "panel" = right panel beside a chat.
import { useCallback, useEffect, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../auth/AuthProvider'
import { initials } from '../components/AppShell'
import { IconBack, IconClose, IconPerson } from '../components/icons'
import { contactName, useInbox, type InboxRow } from '../inbox/InboxProvider'
import { dateTime, whenLabel } from '../lib/time'
import { supabase } from '../lib/supabase'
import { isLostStage, useMoveLead } from './useMoveLead'

type Note = { id: string; text: string; author_id: string | null; created_at: string; updated_at: string }
type LeadEvent = {
  id: number; actor_id: string | null; created_at: string
  from_stage_id: number | null; to_stage_id: number | null; from_owner_id: string | null; to_owner_id: string | null
}

const linkBtn = { border: 0, background: 'transparent', padding: 0, font: 'inherit', fontSize: 12, cursor: 'pointer' } as const

function Notes({ leadId }: { leadId: string }) {
  const { profile } = useAuth()
  const { names } = useInbox()
  const [notes, setNotes] = useState<Note[]>([])
  const [text, setText] = useState('')
  const [editing, setEditing] = useState<{ id: string; text: string } | null>(null)
  const [error, setError] = useState('')

  const load = useCallback(async () => {
    const { data } = await supabase.from('notes').select('id, text, author_id, created_at, updated_at')
      .eq('lead_id', leadId).order('created_at', { ascending: false })
    setNotes((data ?? []) as Note[])
  }, [leadId])
  useEffect(() => { load() }, [load])

  async function run(p: PromiseLike<{ error: unknown }>) {
    const { error } = await p
    setError(error ? 'Could not save the note. Try again.' : '')
    if (!error) load()
    return !error
  }

  async function add() {
    if (await run(supabase.from('notes').insert({ lead_id: leadId, author_id: profile!.id, text: text.trim() }))) setText('')
  }
  async function saveEdit() {
    if (!editing) return
    if (await run(supabase.from('notes').update({ text: editing.text.trim(), updated_at: new Date().toISOString() }).eq('id', editing.id))) setEditing(null)
  }
  async function remove(n: Note) {
    if (window.confirm('Delete this note? This cannot be undone.')) run(supabase.from('notes').delete().eq('id', n.id))
  }

  return (
    <div className="kv">
      <label className="k" htmlFor={`note-${leadId}`}>Notes</label>
      <textarea className="input" id={`note-${leadId}`} value={text} onChange={(e) => setText(e.target.value)} maxLength={4000}
        placeholder="Add a note for the team" style={{ height: 80, padding: '12px 16px', resize: 'none' }} />
      <div style={{ display: 'flex', gap: 8, justifyContent: 'space-between', alignItems: 'center' }}>
        <span className="help">Internal only. Never sent to the customer.</span>
        <button className="btn btn-primary" type="button" style={{ width: 'auto', height: 44 }} disabled={!text.trim()} onClick={add}>Save</button>
      </div>
      {error && <p className="help" role="alert" style={{ color: 'var(--danger)', margin: 0 }}>{error}</p>}
      {notes.map((n) => {
        const mine = n.author_id === profile?.id
        const canDelete = mine || profile?.role === 'admin'
        if (editing?.id === n.id) {
          return (
            <div className="note" key={n.id}>
              <label htmlFor={`edit-${n.id}`} style={{ position: 'absolute', width: 1, height: 1, overflow: 'hidden', clip: 'rect(0 0 0 0)' }}>Edit note</label>
              <textarea className="input" id={`edit-${n.id}`} value={editing.text} maxLength={4000} autoFocus
                onChange={(e) => setEditing({ id: n.id, text: e.target.value })} style={{ height: 80, padding: '10px 12px', resize: 'none' }} />
              <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
                <button className="btn btn-ghost" type="button" style={{ width: 'auto', height: 36 }} onClick={() => setEditing(null)}>Cancel</button>
                <button className="btn btn-primary" type="button" style={{ width: 'auto', height: 36 }} disabled={!editing.text.trim()} onClick={saveEdit}>Save</button>
              </div>
            </div>
          )
        }
        return (
          <div className="note" key={n.id}>
            <span style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{n.text}</span>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, alignItems: 'center' }}>
              <span className="help">
                {names[n.author_id ?? ''] ?? 'Former user'} · {whenLabel(n.created_at)}{n.updated_at !== n.created_at && ' · edited'}
              </span>
              <span style={{ display: 'flex', gap: 12 }}>
                {mine && <button type="button" className="link" style={linkBtn} onClick={() => setEditing({ id: n.id, text: n.text })}>Edit</button>}
                {canDelete && <button type="button" className="link" style={linkBtn} onClick={() => remove(n)}>Delete</button>}
              </span>
            </div>
          </div>
        )
      })}
    </div>
  )
}

function History({ row }: { row: InboxRow }) {
  const { names, stages } = useInbox()
  const [events, setEvents] = useState<LeadEvent[]>([])

  // Reloads when the lead changes. Listens to the leads table (realtime is on for it, not for lead_events): the
  // history row is written by a trigger in the same transaction, so it exists when the update event arrives.
  // The optimistic row update alone fires before the save finishes and would fetch stale history.
  const leadId = row.lead_id!
  useEffect(() => {
    const load = () => supabase.from('lead_events')
      .select('id, actor_id, created_at, from_stage_id, to_stage_id, from_owner_id, to_owner_id')
      .eq('lead_id', leadId).order('created_at', { ascending: false }).limit(50)
      .then(({ data }) => setEvents((data ?? []) as LeadEvent[]))
    load()
    const channel = supabase.channel(`lead-history-${leadId}`)
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'leads', filter: `id=eq.${leadId}` }, load)
      .subscribe()
    return () => { supabase.removeChannel(channel) }
  }, [leadId])

  const stage = (id: number | null) => stages.find((s) => s.id === id)?.name ?? 'a deleted stage'
  const person = (id: string | null) => (id ? names[id] ?? 'a former user' : 'Unassigned')

  function describe(e: LeadEvent) {
    if (e.from_stage_id === null) {
      if (!e.to_owner_id) return 'Lead created, unassigned'
      return `Lead created, assigned to ${person(e.to_owner_id)}${e.actor_id ? '' : ' by round-robin'}`
    }
    const parts = []
    if (e.from_stage_id !== e.to_stage_id) parts.push(`moved the lead from ${stage(e.from_stage_id)} to ${stage(e.to_stage_id)}`)
    if (e.from_owner_id !== e.to_owner_id) parts.push(`changed owner to ${person(e.to_owner_id)}`)
    return `${e.actor_id ? names[e.actor_id] ?? 'A former user' : 'System'} ${parts.join(' and ')}`
  }

  return (
    <div className="kv">
      <span className="k">History</span>
      <ul className="history" style={{ listStyle: 'none', margin: 0, padding: 0 }}>
        {events.map((e) => (
          <li key={e.id}><span style={{ flex: 'none' }}>{whenLabel(e.created_at)}</span><span style={{ color: 'var(--ink)' }}>{describe(e)}</span></li>
        ))}
      </ul>
    </div>
  )
}

function Fields({ row }: { row: InboxRow }) {
  const { stages, staff } = useInbox()
  const { move, setOwner, ui } = useMoveLead()
  const owners = staff.filter((p) => p.status === 'active' || p.id === row.owner_id)
  const sid = row.lead_id!
  return (
    <>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 16, alignItems: 'start' }}>
        <div className="kv">
          <label className="k" htmlFor={`stage-${sid}`}>Stage</label>
          <select className="select" id={`stage-${sid}`} value={row.stage_id ?? ''} onChange={(e) => move(row, Number(e.target.value))}>
            {stages.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        </div>
        <div className="kv">
          <label className="k" htmlFor={`owner-${sid}`}>Owner</label>
          <select className="select" id={`owner-${sid}`} value={row.owner_id ?? ''}
            onChange={(e) => setOwner(row, e.target.value || null, e.target.selectedOptions[0]!.text)}>
            {owners.map((p) => <option key={p.id} value={p.id}>{p.name}{p.role === 'admin' ? ' (Admin)' : ''}</option>)}
            <option value="">Unassigned</option>
          </select>
        </div>
      </div>
      {isLostStage(row.stage_name) && row.lost_reason && (
        <div className="kv"><span className="k">Lost reason</span><span>{row.lost_reason}</span></div>
      )}
      {ui}
    </>
  )
}

export default function LeadDetail({ leadId, variant }: { leadId: string; variant: 'drawer' | 'page' | 'panel' }) {
  const { rows, loaded } = useInbox()
  const navigate = useNavigate()
  const location = useLocation()
  const row = rows.find((r) => r.lead_id === leadId)
  const close = () => (variant === 'page' && location.key !== 'default' ? navigate(-1) : navigate('/pipeline'))

  if (!row) {
    return (
      <section className={variant === 'panel' ? 'pane lead' : 'drawer'} aria-label="Lead detail" style={variant === 'page' ? { flex: 1, borderRadius: 0 } : { flex: '0 0 420px' }}>
        <div className="state app-state">
          <p className="sub" style={{ margin: 0 }}>{loaded ? 'This lead does not exist or was deleted.' : 'Loading...'}</p>
          {loaded && variant !== 'panel' && <Link to="/pipeline">Back to pipeline</Link>}
        </div>
      </section>
    )
  }

  const name = contactName(row)
  const created = row.lead_created_at ? ` · Created ${dateTime(row.lead_created_at)}` : ''

  if (variant === 'panel') {
    return (
      <aside className="pane lead" aria-label="Lead detail">
        <h2 className="h2">Lead</h2>
        <Fields row={row} />
        <div className="kv"><span className="k">Phone</span><span>+{row.phone}</span></div>
        {row.lead_created_at && <div className="kv"><span className="k">Lead created</span><span>{dateTime(row.lead_created_at)}</span></div>}
        <div style={{ height: 1, background: 'var(--line)', flex: 'none' }} />
        <Notes leadId={leadId} />
        <div style={{ height: 1, background: 'var(--line)', flex: 'none' }} />
        <History row={row} />
      </aside>
    )
  }

  const page = variant === 'page'
  return (
    <section className="drawer" role={page ? undefined : 'dialog'} aria-labelledby="ld-name"
      style={page ? { flex: 1, borderRadius: 0, boxShadow: 'none' } : { flex: '0 0 420px', minWidth: 0 }}>
      <div className={page ? 'mob-head' : 'drawer-head'}>
        {page && <button className="icon-btn plain-btn" type="button" onClick={close} aria-label="Back" style={{ position: 'static' }}><IconBack /></button>}
        {!page && <span className="cava" aria-hidden="true">{row.profile_name ? initials(row.profile_name) : <IconPerson />}</span>}
        <div style={{ display: 'flex', flexDirection: 'column', flex: 1, minWidth: 0 }}>
          <h1 className={page ? 'name' : 'h2'} id="ld-name" style={{ margin: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{name}</h1>
          <span className="help">+{row.phone}{created}</span>
        </div>
        <Link className="btn btn-ghost" to={`/c/${row.conversation_id}`} style={{ width: 'auto', height: 44, flex: 'none' }}>Open chat</Link>
        {!page && <button className="icon-btn plain-btn" type="button" onClick={close} aria-label="Close lead" style={{ position: 'static' }}><IconClose /></button>}
      </div>
      <div className="drawer-body">
        <Fields row={row} />
        <div style={{ height: 1, background: 'var(--line)', flex: 'none' }} />
        <Notes leadId={leadId} />
        <div style={{ height: 1, background: 'var(--line)', flex: 'none' }} />
        <History row={row} />
      </div>
    </section>
  )
}
