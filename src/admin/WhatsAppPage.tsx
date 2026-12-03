// Admin > WhatsApp (flow 6.8): read-only connection status from whatsapp_status().
import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { IconAlert } from '../components/icons'
import { dateTime } from '../lib/time'

export type WhatsAppStatus = {
  phone: string | null
  last_message_at: string | null
  last_webhook_at: string | null
  problem: boolean
  problem_since: string | null
  failing_events: number
}

export async function fetchWhatsAppStatus() {
  const { data, error } = await supabase.rpc('whatsapp_status')
  return error ? null : ((data as WhatsAppStatus[])[0] ?? null)
}

export default function WhatsAppPage() {
  const [st, setSt] = useState<WhatsAppStatus | null>(null)
  const [failed, setFailed] = useState(false)
  const load = useCallback(async () => {
    const s = await fetchWhatsAppStatus()
    setSt(s)
    setFailed(!s)
  }, [])
  useEffect(() => { load() }, [load])

  const state = !st ? null : st.problem ? ['bad', 'Problem'] : st.last_webhook_at ? ['ok', 'Connected'] : ['off', 'No messages yet']

  return (
    <>
      <div className="toolbar">
        <h1 className="h1" style={{ margin: 0 }}>WhatsApp</h1>
        <button type="button" className="sm-btn" onClick={load}>Refresh</button>
      </div>
      {!st && !failed && <p className="help" style={{ margin: 0 }}>Loading...</p>}
      {failed && <div className="alert" role="alert"><IconAlert /><span>Could not load the status. Try again.</span></div>}
      {st?.problem && (
        <div className="banner bad" role="alert">
          <span className="ico"><IconAlert /></span>
          <span>
            {st.failing_events === 1 ? '1 webhook event' : `${st.failing_events} webhook events`} could not be saved since {dateTime(st.problem_since!)}.
            Messages may be missing. Check the whatsapp-webhook function logs in Supabase.
          </span>
        </div>
      )}
      {st && (
        <div className="cell" style={{ maxWidth: 720 }}>
          <div className="kgrid">
            <div className="kv"><span className="k">Business phone number</span><span className="v">{st.phone ? `+${st.phone}` : 'Not known yet'}</span></div>
            <div className="kv"><span className="k">Status</span><span><span className={`st ${state![0]}`}>{state![1]}</span></span></div>
            <div className="kv"><span className="k">Last received message</span><span className="v">{st.last_message_at ? dateTime(st.last_message_at) : 'None yet'}</span></div>
            <div className="kv"><span className="k">Last webhook call</span><span className="v">{st.last_webhook_at ? dateTime(st.last_webhook_at) : 'None yet'}</span></div>
          </div>
          <p className="help" style={{ margin: 0 }}>The connection is set up in Meta and Supabase, not here. The phone number shows after the first webhook call.</p>
        </div>
      )}
    </>
  )
}
