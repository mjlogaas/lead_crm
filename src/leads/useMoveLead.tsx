// Moving a lead to another stage, shared by the board, list and lead detail:
// asks for an optional reason when the stage is Lost, then shows "Moved to <stage>. Undo" or the failure toast.
import { useEffect, useRef, useState } from 'react'
import { contactName, useInbox, type InboxRow, type LeadPatch } from '../inbox/InboxProvider'

// shortcut: Lost is found by name; if admins rename it (Phase 6) the reason prompt stops; add a stage flag then.
export const isLostStage = (name: string | null | undefined) => name?.trim().toLowerCase() === 'lost'

type Toast = { text: string; undo?: () => void }

function LostReasonDialog({ name, onSave, onCancel }: { name: string; onSave: (reason: string | null) => void; onCancel: () => void }) {
  const [reason, setReason] = useState('')
  const input = useRef<HTMLInputElement>(null)
  useEffect(() => {
    input.current?.focus()
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && onCancel()
    document.addEventListener('keydown', esc)
    return () => document.removeEventListener('keydown', esc)
  }, [onCancel])
  return (
    <>
      <div className="scrim" aria-hidden="true" onClick={onCancel} style={{ position: 'fixed', zIndex: 40 }} />
      <form className="dialog" role="dialog" aria-modal="true" aria-labelledby="lost-title"
        style={{ position: 'fixed', zIndex: 41, width: 'min(440px, calc(100vw - 32px))' }}
        onSubmit={(e) => { e.preventDefault(); onSave(reason.trim() || null) }}>
        <div className="head">
          <h1 className="h2" id="lost-title">Moved to Lost</h1>
          <p className="sub">{name}. Add a short reason so the team knows why. You can skip this.</p>
        </div>
        <div className="field">
          <label className="label" htmlFor="lost-reason">Reason (optional)</label>
          <input className="input" id="lost-reason" ref={input} type="text" maxLength={200} value={reason}
            onChange={(e) => setReason(e.target.value)} placeholder="For example: bought elsewhere, too expensive" />
        </div>
        <p className="help" style={{ margin: 0 }}>The chat stays open. Replies are still possible within the 24-hour window.</p>
        <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
          <button className="btn btn-ghost" type="button" style={{ width: 'auto' }} onClick={() => onSave(null)}>Skip</button>
          <button className="btn btn-primary" type="submit" style={{ width: 'auto' }} disabled={!reason.trim()}>Save reason</button>
        </div>
      </form>
    </>
  )
}

export function useMoveLead() {
  const { stages, updateLead } = useInbox()
  const [ask, setAsk] = useState<{ row: InboxRow; stageId: number } | null>(null)
  const [toast, setToast] = useState<Toast | null>(null)
  const timer = useRef<number | undefined>(undefined)

  function show(t: Toast) {
    clearTimeout(timer.current)
    setToast(t)
    timer.current = window.setTimeout(() => setToast(null), 6000)
  }
  useEffect(() => () => clearTimeout(timer.current), [])

  async function commit(row: InboxRow, patch: LeadPatch, done: string) {
    const before: LeadPatch = { stage_id: row.stage_id ?? undefined, owner_id: row.owner_id, lost_reason: row.lost_reason }
    const undo: LeadPatch = Object.fromEntries(Object.keys(patch).map((k) => [k, before[k as keyof LeadPatch]]))
    const ok = await updateLead(row.lead_id!, patch)
    show(ok
      ? { text: done, undo: () => { setToast(null); updateLead(row.lead_id!, undo) } }
      : { text: patch.stage_id !== undefined ? 'Could not move lead. Try again.' : 'Could not save. Try again.' })
  }

  function move(row: InboxRow, stageId: number) {
    if (!row.lead_id || stageId === row.stage_id) return
    const stage = stages.find((s) => s.id === stageId)
    if (isLostStage(stage?.name)) setAsk({ row, stageId })
    else commit(row, { stage_id: stageId, lost_reason: null }, `Moved to ${stage?.name}.`)
  }

  function setOwner(row: InboxRow, ownerId: string | null, ownerName: string) {
    if (!row.lead_id || ownerId === row.owner_id) return
    commit(row, { owner_id: ownerId }, `Owner changed to ${ownerName}.`)
  }

  const ui = (
    <>
      {ask && (
        <LostReasonDialog name={contactName(ask.row)} onCancel={() => setAsk(null)}
          onSave={(reason) => {
            commit(ask.row, { stage_id: ask.stageId, lost_reason: reason }, 'Moved to Lost.')
            setAsk(null)
          }} />
      )}
      {toast && (
        <div className="ptoast" role="status" style={{ position: 'fixed', zIndex: 30, bottom: 96 }}>
          {toast.text}
          {toast.undo && <button type="button" onClick={toast.undo}>Undo</button>}
        </div>
      )}
    </>
  )

  return { move, setOwner, ui }
}
