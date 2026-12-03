// Inbox: chat list on the left and the open chat (desktop), or one of the two full screen (mobile).
import type { CSSProperties } from 'react'
import { Link, useLocation, useParams } from 'react-router-dom'
import { useEffect } from 'react'
import { useToast } from '../admin/Dialog'
import { useAuth } from '../auth/AuthProvider'
import { initials } from '../components/AppShell'
import { IconDoc, IconMic, IconPerson, IconPhoto, IconRetry } from '../components/icons'
import { contactName, useInbox, type InboxRow } from '../inbox/InboxProvider'
import { useIsMobile } from '../lib/useIsMobile'
import { rowTime } from '../lib/time'
import Chat from './Chat'
import LeadDetail from '../leads/LeadDetail'

const TYPE_LABEL: Record<string, string> = {
  image: 'Photo', audio: 'Voice message', document: 'Document', sticker: 'Sticker', video: 'Video',
}

export const typeLabel = (type: string) => TYPE_LABEL[type] ?? 'Unsupported message type'
export const typeIcon = (type: string, size?: number) =>
  type === 'image' ? <IconPhoto size={size} /> : type === 'audio' ? <IconMic size={size} /> : type === 'document' ? <IconDoc size={size} /> : null

export function ReconnectingBanner({ style }: { style?: CSSProperties }) {
  return (
    <div className="banner" role="status" style={{ background: '#ffe6c4', ...style }}>
      <IconRetry />
      <span><strong style={{ fontWeight: 500 }}>Reconnecting...</strong> You can keep typing. Replies send when the connection is back.</span>
    </div>
  )
}

function Row({ r, selected }: { r: InboxRow; selected: boolean }) {
  const { profile } = useAuth()
  const { names } = useInbox()
  const name = contactName(r)
  const type = r.last_type ?? 'text'
  let prefix = ''
  if (r.last_direction === 'outbound') {
    prefix = r.last_sender_id === profile?.id ? 'You: ' : `${(names[r.last_sender_id ?? ''] ?? 'Staff').split(' ')[0]}: `
  }
  const text = r.last_text ?? (type === 'text' ? '' : typeLabel(type))
  return (
    <Link className={selected ? 'row selected' : 'row'} to={`/c/${r.conversation_id}`} aria-current={selected ? 'true' : undefined}>
      <span className="cava" aria-hidden="true">{r.profile_name ? initials(r.profile_name) : <IconPerson />}</span>
      <div style={{ minWidth: 0 }}>
        <div className="row-top"><span className="name">{name}</span><span className="time">{rowTime(r.last_message_at)}</span></div>
        <div className="row-mid">
          <span className="preview" style={r.unread ? { color: 'var(--ink)', fontWeight: 500 } : undefined}>
            {typeIcon(type)}<span>{prefix}{text}</span>
          </span>
          {r.unread > 0 && <span className="unread" aria-label={`${r.unread} unread`}>{r.unread}</span>}
        </div>
        <div className="row-meta">
          {r.stage_name && <span className="chip">{r.stage_name}</span>}
          {r.owner_name && <span className="mini-ava" title={`Owner ${r.owner_name}`}>{initials(r.owner_name)}</span>}
          {r.owner_id && r.owner_id === profile?.id && <span className="you">Assigned to you</span>}
        </div>
      </div>
    </Link>
  )
}

function ChatList({ selected, mobile }: { selected?: string; mobile: boolean }) {
  const { rows, loaded, reconnecting } = useInbox()
  return (
    <section className="pane list" aria-label="Chats" style={mobile ? { flex: 1 } : undefined}>
      {!mobile && (
        <div className="list-head">
          <h1 className="h2">Inbox</h1>
          <span className="help">Newest first</span>
        </div>
      )}
      {reconnecting && <ReconnectingBanner style={{ margin: mobile ? '12px 12px 4px' : '0 12px 8px' }} />}
      {loaded && rows.length === 0 ? (
        <div className="state app-state">
          <span className="cava" aria-hidden="true"><IconPerson /></span>
          <p className="sub" style={{ margin: 0 }}>No chats yet. Messages sent to your WhatsApp number will appear here.</p>
        </div>
      ) : (
        <div className="rows" style={mobile ? { paddingTop: 8 } : undefined}>
          {rows.map((r) => <Row key={r.conversation_id} r={r} selected={r.conversation_id === selected} />)}
        </div>
      )}
    </section>
  )
}

export default function Inbox() {
  const { id } = useParams()
  const mobile = useIsMobile()
  const { rows } = useInbox()
  const leadId = rows.find((r) => r.conversation_id === id)?.lead_id
  // "Chat deleted" note passed by DeleteChat when it navigates here.
  const note = (useLocation().state as { toast?: string } | null)?.toast
  const toast = useToast()
  useEffect(() => { if (note) toast.show(note) }, [note]) // eslint-disable-line react-hooks/exhaustive-deps
  if (mobile) return id ? <Chat key={id} id={id} mobile /> : <><ChatList mobile />{toast.node}</>
  return (
    <>
      <ChatList selected={id} mobile={false} />
      {id ? (
        <>
          <Chat key={id} id={id} mobile={false} />
          {leadId && <LeadDetail key={leadId} leadId={leadId} variant="panel" />}
        </>
      ) : (
        <section className="pane chat" aria-label="Chat">
          <div className="state app-state"><p className="sub" style={{ margin: 0 }}>Select a chat to read and reply.</p></div>
        </section>
      )}
      {toast.node}
    </>
  )
}
