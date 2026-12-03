// One chat: header, thread (newest page first, older pages on scroll up), composer with the 24-hour window.
import { Fragment, useCallback, useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useAuth } from '../auth/AuthProvider'
import { initials } from '../components/AppShell'
import { IconAlert, IconArrowDown, IconBack, IconClock, IconPerson, IconRetry, IconSend, IconTicks, IconTrash } from '../components/icons'
import { contactName, useInbox, type Message } from '../inbox/InboxProvider'
import { clock, dateTime, dayLabel, sameDay } from '../lib/time'
import { supabase } from '../lib/supabase'
import { ImageViewer } from '../media/ImageViewer'
import { MediaBubble } from '../media/MediaBubble'
import { DeleteChat } from '../admin/DeleteChat'
import { ReconnectingBanner, typeIcon, typeLabel } from './Inbox'

const PAGE = 50
const MAX_JUMP_PAGES = 20
const COLS = 'id, conversation_id, direction, type, text, status, error, sender_id, created_at, filename:raw->document->>filename'
const STATUS_LABEL: Record<string, string> = { sending: 'Sending', sent: 'Sent', delivered: 'Delivered', read: 'Read' }
const draftKey = (id: string) => `crm.draft.${id}`

// Adds or updates messages by id, oldest first.
function merge(list: Message[], incoming: Message[]) {
  const byId = new Map(list.map((m) => [m.id, m]))
  for (const m of incoming) byId.set(m.id, { ...byId.get(m.id), ...m })
  return [...byId.values()].sort((a, b) => Date.parse(a.created_at) - Date.parse(b.created_at) || (a.id < b.id ? -1 : 1))
}

async function fetchPage(conversationId: string, before?: Message) {
  let q = supabase.from('messages').select(COLS).eq('conversation_id', conversationId)
    .order('created_at', { ascending: false }).order('id', { ascending: false }).limit(PAGE)
  if (before) q = q.or(`created_at.lt."${before.created_at}",and(created_at.eq."${before.created_at}",id.lt.${before.id})`)
  const { data, error } = await q
  return error ? null : (data as Message[]).reverse()
}

async function errorText(error: unknown) {
  try {
    const body = await (error as { context: Response }).context.json()
    if (body?.error) return String(body.error)
  } catch {
    // network error or no JSON body
  }
  return 'Could not send. Check your connection.'
}

function Bubble({ m, flash, menuOpen, onMenu, onRetry, onDelete, onOpenImage, onSettle }: {
  m: Message; flash: boolean; menuOpen: boolean; onMenu: () => void; onRetry: () => void; onDelete: () => void; onOpenImage: () => void; onSettle: () => void
}) {
  const { names } = useInbox()
  const out = m.direction === 'outbound'
  const failed = out && m.status === 'failed'
  const media = typeIcon(m.type, 16)

  let body
  if (m.type === 'text') body = <div className={failed ? 'bubble failed' : 'bubble'} style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{m.text}</div>
  else if (m.type === 'image' || m.type === 'audio' || m.type === 'document') body = (
    <div className="bubble"><MediaBubble m={m} onOpenImage={onOpenImage} onSettle={onSettle} /></div>
  )
  else body = (
    <div className="bubble" style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>
      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: 'var(--ink-muted)' }}>{media}{typeLabel(m.type)}</span>
      {m.text && <div>{m.text}</div>}
    </div>
  )

  return (
    <div className={`${out ? 'msg out' : 'msg in'}${flash ? ' hit' : ''}`} data-mid={m.id}>
      {body}
      {failed ? (
        <button type="button" className="meta fail" onClick={onMenu} aria-haspopup="menu" aria-expanded={menuOpen}
          style={{ border: 0, background: 'transparent', font: 'inherit', fontSize: 11, padding: 0, cursor: 'pointer', textAlign: 'right' }}>
          <IconAlert />Failed: {(m.error ?? 'Not sent').replace(/\.$/, '')}. Tap for options.
        </button>
      ) : out ? (
        <span className="meta">
          {names[m.sender_id ?? ''] ?? 'Staff'} · {m.status === 'sending' ? 'Sending' : `${clock(m.created_at)} · ${STATUS_LABEL[m.status ?? ''] ?? ''}`}
          {m.status === 'sending' ? <IconClock /> : m.status === 'delivered' || m.status === 'read' ? <IconTicks read={m.status === 'read'} /> : null}
        </span>
      ) : (
        <span className="meta">{clock(m.created_at)}</span>
      )}
      {failed && menuOpen && (
        <div className="pop" role="menu" aria-label="Failed message options" ref={(el) => el?.scrollIntoView({ block: 'nearest' })}>
          <button type="button" role="menuitem" onClick={onRetry}><IconRetry />Retry</button>
          <button type="button" role="menuitem" onClick={onDelete} style={{ color: 'var(--danger)' }}><IconTrash />Delete</button>
        </div>
      )}
    </div>
  )
}

export default function Chat({ id, mobile }: { id: string; mobile: boolean }) {
  const { profile } = useAuth()
  const { rows, loaded: inboxLoaded, reconnecting, markRead, onMessage, onReconnect } = useInbox()
  const row = rows.find((r) => r.conversation_id === id)

  const [msgs, setMsgs] = useState<Message[]>([])
  const [loaded, setLoaded] = useState(false)
  const [hasMore, setHasMore] = useState(false)
  const [loadingOlder, setLoadingOlder] = useState(false)
  const [pill, setPill] = useState(false)
  const [menuFor, setMenuFor] = useState<string | null>(null)
  const [viewing, setViewing] = useState<string | null>(null) // message id of the open photo
  const target = useSearchParams()[0].get('m') // message to open at, set by a search result
  const [jump, setJump] = useState<string | null>(null) // loaded, waiting to be scrolled to
  const [flash, setFlash] = useState<string | null>(null)
  const [draft, setDraft] = useState(() => localStorage.getItem(draftKey(id)) ?? '')
  const [now, setNow] = useState(() => Date.now())

  const threadRef = useRef<HTMLDivElement>(null)
  const atBottom = useRef(true)
  const prevHeight = useRef<number | null>(null)
  const queue = useRef<Message[]>([])
  const online = useRef(!reconnecting)
  online.current = !reconnecting

  // Newest page on open. With ?m=<message id> (from search) keep loading older pages until that message is in.
  // shortcut: gives up after MAX_JUMP_PAGES pages (1000 messages) and just shows the newest page; add a
  // "messages around" query if chats get that long.
  useEffect(() => {
    let live = true
    ;(async () => {
      let all = await fetchPage(id)
      if (!live) return
      if (all) {
        let more = all.length === PAGE
        for (let n = 0; target && n < MAX_JUMP_PAGES && more && !all.some((m) => m.id === target); n++) {
          const older = await fetchPage(id, all[0]!)
          if (!live) return
          if (!older) break
          all = merge(all, older)
          more = older.length === PAGE
        }
        if (target && all.some((m) => m.id === target)) {
          atBottom.current = false // keeps the scroll effect from jumping to the newest message
          setJump(target)
        }
        setMsgs(all)
        setHasMore(more)
      }
      setLoaded(true)
    })()
    return () => { live = false }
  }, [id, target])

  // Bring the searched message into view and flash it for two seconds.
  useLayoutEffect(() => {
    if (!jump) return
    const el = threadRef.current?.querySelector(`[data-mid="${jump}"]`)
    if (!el) return
    el.scrollIntoView({ block: 'center' })
    setFlash(jump)
    setJump(null)
  }, [jump, msgs])
  useEffect(() => {
    if (!flash) return
    const t = window.setTimeout(() => setFlash(null), 2000)
    return () => clearTimeout(t)
  }, [flash])

  // Keep the view at the bottom, or in place after older messages are added above.
  useLayoutEffect(() => {
    const el = threadRef.current
    if (!el) return
    if (prevHeight.current !== null) {
      el.scrollTop += el.scrollHeight - prevHeight.current
      prevHeight.current = null
    } else if (atBottom.current) {
      el.scrollTop = el.scrollHeight
    }
  }, [msgs])

  const loadOlder = useCallback(async () => {
    if (loadingOlder || !hasMore || !msgs.length) return
    setLoadingOlder(true)
    const page = await fetchPage(id, msgs[0])
    if (page) {
      prevHeight.current = threadRef.current?.scrollHeight ?? null
      setMsgs((l) => merge(l, page))
      setHasMore(page.length === PAGE)
    }
    setLoadingOlder(false)
  }, [id, msgs, hasMore, loadingOlder])

  function onScroll() {
    const el = threadRef.current!
    atBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 40
    if (atBottom.current) setPill(false)
    if (el.scrollTop < 80) loadOlder()
  }

  // Media bubbles change height when they load; stay on the newest message if the user has not scrolled away.
  const repin = useCallback(() => {
    const el = threadRef.current
    if (el && atBottom.current) el.scrollTop = el.scrollHeight
  }, [])

  function toBottom() {
    atBottom.current = true
    setPill(false)
    threadRef.current?.scrollTo({ top: threadRef.current.scrollHeight, behavior: 'smooth' })
  }

  // Read marking: on open, and whenever unread messages arrive while the user is at the bottom of a visible tab.
  const unread = row?.unread ?? 0
  useEffect(() => {
    const check = () => {
      if (unread > 0 && atBottom.current && document.visibilityState === 'visible') markRead(id)
    }
    check()
    document.addEventListener('visibilitychange', check)
    return () => document.removeEventListener('visibilitychange', check)
  }, [id, unread, markRead, msgs])

  const deliver = useCallback(async (m: Message) => {
    if (!online.current) {
      queue.current.push(m)
      return
    }
    const { error } = await supabase.functions.invoke('send-message', { body: { id: m.id, conversation_id: id, text: m.text } })
    if (error) {
      const reason = await errorText(error)
      setMsgs((l) => l.map((x) => (x.id === m.id && x.status === 'sending' ? { ...x, status: 'failed', error: reason } : x)))
    }
  }, [id])

  // Realtime for this chat.
  useEffect(() => onMessage((e) => {
    if (e.eventType === 'DELETE') {
      setMsgs((l) => l.filter((m) => m.id !== e.old.id))
      return
    }
    if (e.new.conversation_id !== id) return
    setMsgs((l) => merge(l, [e.new]))
    if (e.eventType === 'INSERT' && !atBottom.current) setPill(true)
  }), [id, onMessage])

  // After a dropped connection: load what was missed, then send queued replies.
  useEffect(() => onReconnect(() => {
    fetchPage(id).then((page) => page && setMsgs((l) => merge(l, page)))
    const queued = queue.current
    queue.current = []
    queued.forEach(deliver)
  }), [id, onReconnect, deliver])

  // Draft survives reloads and sign-out.
  useEffect(() => {
    if (draft) localStorage.setItem(draftKey(id), draft)
    else localStorage.removeItem(draftKey(id))
  }, [id, draft])

  // Reply window: re-render when it expires.
  const expires = row?.window_expires_at ? Date.parse(row.window_expires_at) : 0
  const windowOpen = expires > now
  useEffect(() => {
    if (!windowOpen) return
    const t = window.setTimeout(() => setNow(Date.now()), Math.min(expires - Date.now() + 500, 2_000_000_000))
    return () => clearTimeout(t)
  }, [expires, windowOpen])
  useEffect(() => setNow(Date.now()), [expires])

  function send() {
    const text = draft.trim()
    if (!text || !windowOpen || !profile) return
    const m: Message = {
      id: crypto.randomUUID(), conversation_id: id, direction: 'outbound', type: 'text', text,
      status: 'sending', error: null, sender_id: profile.id, created_at: new Date().toISOString(),
    }
    atBottom.current = true
    setMsgs((l) => merge(l, [m]))
    setDraft('')
    deliver(m)
  }

  function retry(m: Message) {
    setMenuFor(null)
    const again = { ...m, status: 'sending', error: null }
    setMsgs((l) => l.map((x) => (x.id === m.id ? again : x)))
    deliver(again)
  }

  async function remove(m: Message) {
    setMenuFor(null)
    setMsgs((l) => l.filter((x) => x.id !== m.id))
    await supabase.from('messages').delete().eq('id', m.id) // no row when the send never reached the server
  }

  function onKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (!mobile && e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault()
      send()
    }
  }

  if (!row) {
    const gone = inboxLoaded
    return (
      <section className="pane chat" aria-label="Chat" style={mobile ? { flex: 1, borderRadius: 0 } : undefined}>
        <div className="state app-state">
          <p className="sub" style={{ margin: 0 }}>{gone ? 'This chat does not exist or was deleted.' : 'Loading...'}</p>
          {gone && <Link to="/">Back to inbox</Link>}
        </div>
      </section>
    )
  }

  const name = contactName(row)
  const ownerLabel = row.owner_name ?? 'Unassigned'
  const images = msgs.filter((x) => x.type === 'image')

  return (
    <section className="pane chat" aria-label={`Chat with ${name}`} style={mobile ? { flex: 1, borderRadius: 0, boxShadow: 'none' } : undefined}>
      {mobile ? (
        <header className="mob-head">
          <Link className="icon-btn plain-btn" to="/" aria-label="Back to inbox" style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>
            <IconBack />
          </Link>
          <div style={{ display: 'flex', flexDirection: 'column', flex: 1, minWidth: 0 }}>
            <span className="name">{name}</span>
            <span className="help">{[row.stage_name, ownerLabel].filter(Boolean).join(' · ')}</span>
          </div>
          {row.lead_id && <Link className="btn btn-ghost" to={`/pipeline/${row.lead_id}`} style={{ width: 'auto', height: 44, padding: '0 16px' }}>Lead</Link>}
          {profile?.role === 'admin' && <DeleteChat conversationId={id} phone={row.phone} name={name} />}
        </header>
      ) : (
        <div className="chat-head">
          <span className="cava" aria-hidden="true">{row.profile_name ? initials(row.profile_name) : <IconPerson />}</span>
          <div className="who"><span className="name" style={{ fontSize: 16 }}>{name}</span><span className="help">+{row.phone}</span></div>
          {row.stage_name && <span className="chip">{row.stage_name}</span>}
          <span className="chip" style={row.owner_name ? { paddingLeft: 3 } : undefined}>
            {row.owner_name && <span className="mini-ava" style={{ width: 18, height: 18 }}>{initials(row.owner_name)}</span>}
            {ownerLabel}
          </span>
          {profile?.role === 'admin' && <DeleteChat conversationId={id} phone={row.phone} name={name} />}
        </div>
      )}

      {reconnecting && <ReconnectingBanner style={{ margin: '12px 16px 0' }} />}

      <div style={{ position: 'relative', flex: 1, minHeight: 0, display: 'flex' }}>
        <div className="thread" ref={threadRef} onScroll={onScroll} onLoadCapture={repin} style={mobile ? { padding: 12 } : undefined}>
          {loadingOlder && <span className="sep">Loading...</span>}
          {!loaded && <span className="sep">Loading...</span>}
          {msgs.map((m, i) => (
            <Fragment key={m.id}>
              {(i === 0 || !sameDay(msgs[i - 1]!.created_at, m.created_at)) && <span className="sep">{dayLabel(m.created_at)}</span>}
              <Bubble m={m} flash={flash === m.id} menuOpen={menuFor === m.id} onMenu={() => setMenuFor(menuFor === m.id ? null : m.id)}
                onRetry={() => retry(m)} onDelete={() => remove(m)} onOpenImage={() => setViewing(m.id)} onSettle={repin} />
            </Fragment>
          ))}
        </div>
        {pill && (
          <button className="pill-new" type="button" onClick={toBottom}>New message<IconArrowDown /></button>
        )}
      </div>

      {viewing && images.some((x) => x.id === viewing) && (
        <ImageViewer images={images} index={images.findIndex((x) => x.id === viewing)} onClose={() => setViewing(null)} />
      )}

      <div className="composer" style={mobile ? { paddingBottom: 24 } : undefined}>
        {!windowOpen && (
          <div className="banner" role="status">
            <IconClock />
            <span>The 24-hour reply window has closed. You can reply once the customer messages you again.</span>
          </div>
        )}
        <div className="compose-row">
          <label htmlFor="reply" style={{ position: 'absolute', width: 1, height: 1, overflow: 'hidden', clip: 'rect(0 0 0 0)' }}>Reply</label>
          <textarea className="input" id="reply" value={draft} onChange={(e) => setDraft(e.target.value)} onKeyDown={onKeyDown}
            disabled={!windowOpen} placeholder={windowOpen ? 'Write a reply' : 'Replies are paused'} maxLength={4096}
            style={windowOpen ? undefined : { background: '#f2efea', borderColor: 'var(--line)' }} />
          <button className="btn btn-primary" type="button" onClick={send} disabled={!windowOpen || !draft.trim()}
            aria-label={mobile ? 'Send' : undefined} style={mobile ? { width: 48, padding: 0 } : undefined}>
            {!mobile && 'Send'}<IconSend size={mobile ? 18 : 16} />
          </button>
        </div>
        {windowOpen && (
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
            <span className="help">You can reply until {dateTime(row.window_expires_at!)}</span>
            {!mobile && <span className="help">Enter to send · Shift+Enter for a new line</span>}
          </div>
        )}
      </div>
    </section>
  )
}
