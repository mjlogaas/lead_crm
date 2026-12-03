// Admin > Data and retention (flow 6.9): how long messages and media are kept. Deleting a chat is in the chat header.
import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { Dialog, DialogActions, cancelBtn, useToast } from './Dialog'

const OPTIONS: [number | null, string][] = [[null, 'Keep forever'], [365, '1 year'], [730, '2 years']]
const label = (d: number | null) => OPTIONS.find(([v]) => v === d)?.[1] ?? `${d} days`

export default function DataPage() {
  const toast = useToast()
  const [days, setDays] = useState<number | null | undefined>(undefined) // undefined = loading
  const [confirm, setConfirm] = useState<number | null | undefined>(undefined)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    supabase.from('settings').select('retention_days').single().then(({ data }) => setDays(data?.retention_days ?? null))
  }, [])

  async function save(d: number | null) {
    setBusy(true)
    const { error } = await supabase.from('settings').update({ retention_days: d }).eq('id', true)
    setBusy(false)
    setConfirm(undefined)
    if (error) return toast.show('Could not save. Try again.')
    setDays(d)
    toast.show(`Retention set to ${label(d).toLowerCase()}.`)
  }

  // Shortening the period deletes data on the next nightly run, so ask first.
  function pick(d: number | null) {
    if (d === days) return
    if (d !== null && (days === null || d < days!)) setConfirm(d)
    else save(d)
  }

  return (
    <>
      <h1 className="h1" style={{ margin: 0 }}>Data and retention</h1>
      <div className="cell" style={{ maxWidth: 720 }}>
        <p className="cell-k">Keep messages and media for</p>
        {days !== undefined && (
          <div role="radiogroup" aria-label="Keep messages and media for" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {OPTIONS.map(([v, l]) => (
              <button key={l} type="button" role="radio" aria-checked={days === v} className={`radio${days === v ? ' on' : ''}`}
                style={{ font: 'inherit', color: 'var(--ink)', textAlign: 'left' }} disabled={busy} onClick={() => pick(v)}>
                <span className="rb" aria-hidden="true" />{l}
              </button>
            ))}
          </div>
        )}
        <p className="help" style={{ margin: 0 }}>Messages and media older than this are deleted every night. Contacts, leads and notes stay.</p>
      </div>
      <div className="cell" style={{ maxWidth: 720 }}>
        <p className="cell-k">Delete a chat</p>
        <p style={{ margin: 0 }}>Open the chat and choose Delete chat in its header. You type the contact's phone number to confirm.</p>
      </div>

      {confirm !== undefined && (
        <Dialog title={`Keep data for ${label(confirm).toLowerCase()}?`} onClose={() => setConfirm(undefined)}>
          <p style={{ margin: 0 }}>Tonight, messages and media older than {label(confirm).toLowerCase()} are deleted for good. This cannot be undone.</p>
          <DialogActions>
            <button className="btn btn-ghost" type="button" style={cancelBtn} onClick={() => setConfirm(undefined)}>Cancel</button>
            <button className="btn btn-danger" type="button" style={cancelBtn} disabled={busy} onClick={() => save(confirm)}>Set to {label(confirm).toLowerCase()}</button>
          </DialogActions>
        </Dialog>
      )}
      {toast.node}
    </>
  )
}
