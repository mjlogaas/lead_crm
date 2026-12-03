// Admin > Pipeline stages (flows 6.6-6.7): rename, reorder (drag on desktop, Move up/down on mobile), add, delete.
import { useCallback, useEffect, useState, type DragEvent, type FormEvent } from 'react'
import { supabase } from '../lib/supabase'
import { useInbox, type Stage } from '../inbox/InboxProvider'
import { IconAlert, IconChevron, IconTrash } from '../components/icons'
import { useIsMobile } from '../lib/useIsMobile'
import { Dialog, DialogActions, cancelBtn, useToast } from './Dialog'

const nameError = (e: { code?: string; message?: string }) =>
  e.code === '23505' ? 'A stage with this name already exists.' : e.code === '23514' ? 'Enter a name.' : 'Could not save. Try again.'

function NameInput({ initial, label, onSave, onCancel }: {
  initial: string; label: string; onSave: (name: string) => Promise<string | null>; onCancel: () => void
}) {
  const [value, setValue] = useState(initial)
  const [error, setError] = useState<string | null>(null)
  async function submit(e: FormEvent) {
    e.preventDefault()
    const name = value.trim()
    if (!name) return setError('Enter a name.')
    if (name === initial) return onCancel()
    setError(await onSave(name))
  }
  return (
    <form onSubmit={submit} style={{ display: 'flex', flexDirection: 'column', gap: 4, padding: '8px 0' }}>
      <input className="input" aria-label={label} autoFocus value={value} maxLength={40} style={{ height: 40 }}
        aria-invalid={!!error} onChange={(e) => { setValue(e.target.value); setError(null) }}
        onKeyDown={(e) => e.key === 'Escape' && onCancel()} onBlur={() => !error && value.trim() === initial && onCancel()} />
      {error && <span className="help" role="alert" style={{ color: 'var(--danger)' }}>{error}</span>}
      <span className="help">Enter to save, Escape to cancel.</span>
    </form>
  )
}

export default function StagesPage() {
  const { stages: liveStages, rows } = useInbox()
  const mobile = useIsMobile()
  const toast = useToast()
  const [stages, setStages] = useState<Stage[]>(liveStages)
  const [editing, setEditing] = useState<number | 'new' | null>(null)
  const [dragId, setDragId] = useState<number | null>(null)
  const [del, setDel] = useState<Stage | null>(null)
  const [moveTo, setMoveTo] = useState<number | ''>('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => setStages(liveStages), [liveStages])
  // Lead counts come from the inbox rows: every lead has a chat.
  const count = (id: number) => rows.filter((r) => r.lead_id && r.stage_id === id).length

  async function rename(s: Stage, name: string) {
    const { error } = await supabase.from('pipeline_stages').update({ name }).eq('id', s.id)
    if (error) return nameError(error)
    setStages((all) => all.map((x) => (x.id === s.id ? { ...x, name } : x)))
    setEditing(null)
    return null
  }

  async function add(name: string) {
    const position = Math.max(0, ...stages.map((s) => s.position)) + 1
    const { error } = await supabase.from('pipeline_stages').insert({ name, position })
    if (error) return nameError(error)
    setEditing(null)
    toast.show(`Added ${name}.`)
    return null
  }

  const reorder = useCallback(async (next: Stage[]) => {
    const before = stages
    setStages(next)
    const { error } = await supabase.rpc('reorder_stages', { ids: next.map((s) => s.id) })
    if (error) {
      setStages(before)
      toast.show(error.message || 'Could not reorder. Try again.')
    }
  }, [stages, toast])

  function move(i: number, d: -1 | 1) {
    const next = [...stages]
    ;[next[i], next[i + d]] = [next[i + d]!, next[i]!]
    reorder(next)
  }

  function drop(e: DragEvent, target: number) {
    e.preventDefault()
    if (dragId === null || dragId === target) return setDragId(null)
    const next = stages.filter((s) => s.id !== dragId)
    next.splice(next.findIndex((s) => s.id === target) + (stages.findIndex((s) => s.id === dragId) < stages.findIndex((s) => s.id === target) ? 1 : 0), 0, stages.find((s) => s.id === dragId)!)
    setDragId(null)
    reorder(next)
  }

  async function confirmDelete() {
    if (!del) return
    setBusy(true)
    setError(null)
    const { error } = await supabase.rpc('delete_stage', { stage: del.id, move_to: moveTo === '' ? null : moveTo })
    setBusy(false)
    if (error) return setError(error.message)
    toast.show(`Deleted ${del.name}.`)
    setDel(null)
  }

  const delCount = del ? count(del.id) : 0

  return (
    <>
      <div className="toolbar">
        <h1 className="h1" style={{ fontSize: mobile ? 24 : 32, lineHeight: mobile ? '32px' : '40px', margin: 0 }}>Pipeline stages</h1>
        <button type="button" className="btn btn-primary" style={{ width: 'auto', height: 44, padding: '0 20px' }}
          onClick={() => setEditing('new')} disabled={editing === 'new'}>Add stage</button>
      </div>
      <p className="help" style={{ margin: 0 }}>{mobile ? 'Use Move up and Move down to change the order.' : 'Drag a stage to change the order.'} Board columns follow this order.</p>

      <ol style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: 8, maxWidth: 720 }} aria-label="Stages">
        {stages.map((s, i) => {
          const n = count(s.id)
          return (
            <li key={s.id} className={`stg${dragId === s.id ? ' lifted' : ''}`} draggable={!mobile && editing !== s.id}
              style={mobile ? { gridTemplateColumns: 'minmax(0,1fr) auto auto auto', paddingLeft: 16 } : undefined}
              onDragStart={(e) => { setDragId(s.id); e.dataTransfer.effectAllowed = 'move' }}
              onDragEnd={() => setDragId(null)}
              onDragOver={(e) => dragId !== null && e.preventDefault()}
              onDrop={(e) => drop(e, s.id)}>
              {!mobile && <span className="handle" aria-hidden="true">⋮⋮</span>}
              {editing === s.id
                ? <NameInput initial={s.name} label={`Rename ${s.name}`} onSave={(name) => rename(s, name)} onCancel={() => setEditing(null)} />
                : <button type="button" className="sname" style={{ border: 0, background: 'transparent', font: 'inherit', fontWeight: 500, textAlign: 'left', padding: '8px 0', cursor: 'text' }}
                    onClick={() => setEditing(s.id)} aria-label={`${s.name}. Rename`}>{s.name}</button>}
              <span className="help" style={{ whiteSpace: 'nowrap' }}>{n === 1 ? '1 lead' : `${n} leads`}</span>
              {mobile ? (
                <span style={{ display: 'inline-flex' }}>
                  <button type="button" className="ic" aria-label={`Move ${s.name} up`} disabled={i === 0} onClick={() => move(i, -1)}><IconChevron up /></button>
                  <button type="button" className="ic" aria-label={`Move ${s.name} down`} disabled={i === stages.length - 1} onClick={() => move(i, 1)}><IconChevron /></button>
                </span>
              ) : <span />}
              <button type="button" className="ic" aria-label={`Delete ${s.name}`} disabled={stages.length === 1}
                title={stages.length === 1 ? 'The last stage cannot be deleted.' : undefined}
                onClick={() => { setDel(s); setMoveTo(''); setError(null) }}><IconTrash /></button>
            </li>
          )
        })}
        {editing === 'new' && (
          <li className="stg" style={{ gridTemplateColumns: '1fr', padding: '0 16px' }}>
            <NameInput initial="" label="New stage name" onSave={add} onCancel={() => setEditing(null)} />
          </li>
        )}
      </ol>

      {del && (
        <Dialog title={`Delete ${del.name}?`} onClose={() => setDel(null)}>
          {delCount > 0 ? (
            <div className="field">
              <label className="label" htmlFor="move-to">{delCount === 1 ? '1 lead is' : `${delCount} leads are`} in this stage. Move them to:</label>
              <select className="select" id="move-to" value={moveTo} onChange={(e) => setMoveTo(e.target.value ? Number(e.target.value) : '')}>
                <option value="">Choose a stage</option>
                {stages.filter((s) => s.id !== del.id).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            </div>
          ) : <p style={{ margin: 0 }}>No leads are in this stage. It will be removed from the board.</p>}
          {error && <div className="alert" role="alert"><IconAlert /><span>{error}</span></div>}
          <DialogActions>
            <button className="btn btn-ghost" type="button" style={cancelBtn} onClick={() => setDel(null)}>Cancel</button>
            <button className="btn btn-danger" type="button" style={cancelBtn} disabled={busy || (delCount > 0 && moveTo === '')} onClick={confirmDelete}>
              {busy ? 'Deleting...' : delCount > 0 ? 'Move leads and delete' : 'Delete stage'}
            </button>
          </DialogActions>
        </Dialog>
      )}
      {toast.node}
    </>
  )
}
