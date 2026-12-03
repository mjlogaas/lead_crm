// Admin-only "Delete chat" button and its confirm dialog (flow 6.9). Typing the phone number confirms.
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { IconAlert, IconTrash } from '../components/icons'
import { Dialog, DialogActions, callAdmin, cancelBtn } from './Dialog'

const digits = (s: string) => s.replace(/[\s+()-]/g, '')

export function DeleteChat({ conversationId, phone, name }: { conversationId: string; phone: string; name: string }) {
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  const [typed, setTyped] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function remove() {
    setBusy(true)
    setError(null)
    const err = await callAdmin('admin-data', { action: 'delete_chat', conversation_id: conversationId, phone: typed })
    setBusy(false)
    if (err) return setError(err)
    navigate('/', { replace: true, state: { toast: `Chat with ${name} deleted.` } })
  }

  return (
    <>
      <button type="button" className="sm-btn" style={{ color: 'var(--danger)' }} onClick={() => { setOpen(true); setTyped(''); setError(null) }}>
        <IconTrash />Delete chat
      </button>
      {open && (
        <Dialog title="Delete this chat?" onClose={() => setOpen(false)}>
          <p style={{ margin: 0 }}>This deletes everything for {name} and cannot be undone:</p>
          <ul style={{ margin: 0, paddingLeft: 20 }}>
            <li>all messages</li><li>photos, voice notes and documents</li><li>the lead and its notes and history</li>
          </ul>
          <p className="help" style={{ margin: 0 }}>If this contact messages again, a new chat and lead start.</p>
          <div className="field">
            <label className="label" htmlFor="confirm-phone">Type the phone number +{phone} to confirm</label>
            <input className="input" id="confirm-phone" inputMode="tel" autoComplete="off" value={typed} onChange={(e) => setTyped(e.target.value)} />
          </div>
          {error && <div className="alert" role="alert"><IconAlert /><span>{error}</span></div>}
          <DialogActions>
            <button className="btn btn-ghost" type="button" style={cancelBtn} onClick={() => setOpen(false)}>Cancel</button>
            <button className="btn btn-danger" type="button" style={cancelBtn} disabled={busy || digits(typed) !== phone} onClick={remove}>
              {busy ? 'Deleting...' : 'Delete chat'}
            </button>
          </DialogActions>
        </Dialog>
      )}
    </>
  )
}
