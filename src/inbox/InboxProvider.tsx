// Inbox state shared by the shell and the chat: chat list, staff names, realtime events, connection state, sound.
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { supabase } from '../lib/supabase'

export type InboxRow = {
  conversation_id: string
  phone: string
  profile_name: string | null
  last_message_at: string | null
  window_expires_at: string | null
  last_text: string | null
  last_type: string | null
  last_direction: 'inbound' | 'outbound' | null
  last_sender_id: string | null
  unread: number
  lead_id: string | null
  stage_name: string | null
  owner_id: string | null
  owner_name: string | null
}

export type Message = {
  id: string
  conversation_id: string
  direction: 'inbound' | 'outbound'
  type: string
  text: string | null
  status: string | null
  error: string | null
  sender_id: string | null
  created_at: string
}

export type MessageEvent =
  | { eventType: 'INSERT' | 'UPDATE'; new: Message }
  | { eventType: 'DELETE'; old: { id: string } }

type Ctx = {
  rows: InboxRow[]
  loaded: boolean
  totalUnread: number
  names: Record<string, string>
  reconnecting: boolean
  sound: boolean
  setSound: (on: boolean) => void
  markRead: (conversationId: string) => void
  onMessage: (fn: (e: MessageEvent) => void) => () => void
  onReconnect: (fn: () => void) => () => void
}

const InboxContext = createContext<Ctx | null>(null)
const SOUND_KEY = 'crm.sound'

export const contactName = (r: Pick<InboxRow, 'profile_name' | 'phone'>) => r.profile_name || `+${r.phone}`

function beep() {
  try {
    const ac = new AudioContext()
    const osc = ac.createOscillator()
    const gain = ac.createGain()
    osc.frequency.value = 880
    gain.gain.setValueAtTime(0.08, ac.currentTime)
    gain.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + 0.25)
    osc.connect(gain).connect(ac.destination)
    osc.start()
    osc.stop(ac.currentTime + 0.25)
    osc.onended = () => ac.close()
  } catch {
    // no audio (autoplay policy before any click): stay silent
  }
}

export function InboxProvider({ children }: { children: ReactNode }) {
  const [rows, setRows] = useState<InboxRow[]>([])
  const [loaded, setLoaded] = useState(false)
  const [names, setNames] = useState<Record<string, string>>({})
  const [reconnecting, setReconnecting] = useState(false)
  const [sound, setSoundState] = useState(() => localStorage.getItem(SOUND_KEY) === '1')
  const soundRef = useRef(sound)
  const messageFns = useRef(new Set<(e: MessageEvent) => void>())
  const reconnectFns = useRef(new Set<() => void>())
  const timer = useRef<number | undefined>(undefined)

  const load = useCallback(async () => {
    const { data, error } = await supabase.rpc('inbox')
    if (!error) setRows(data as InboxRow[])
    setLoaded(true)
  }, [])

  // shortcut: refetches the whole list on every change; fine for a small team, page it if chats reach the thousands.
  const refresh = useCallback(() => {
    clearTimeout(timer.current)
    timer.current = window.setTimeout(load, 250)
  }, [load])

  const setSound = useCallback((on: boolean) => {
    localStorage.setItem(SOUND_KEY, on ? '1' : '0')
    soundRef.current = on
    setSoundState(on)
  }, [])

  useEffect(() => {
    load()
    supabase.from('profiles').select('id, name').then(({ data }) => {
      setNames(Object.fromEntries((data ?? []).map((p) => [p.id, p.name])))
    })
    if (localStorage.getItem(SOUND_KEY) === null) {
      supabase.from('settings').select('sound_default').single().then(({ data }) => {
        if (data && localStorage.getItem(SOUND_KEY) === null) {
          soundRef.current = data.sound_default
          setSoundState(data.sound_default)
        }
      })
    }
  }, [load])

  useEffect(() => {
    let down = false
    const back = () => {
      if (!down) return
      down = false
      setReconnecting(false)
      load()
      reconnectFns.current.forEach((fn) => fn())
    }
    const lost = () => {
      down = true
      setReconnecting(true)
    }

    const channel = supabase
      .channel('crm-inbox')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'messages' }, (p) => {
        const e = (p.eventType === 'DELETE' ? { eventType: 'DELETE', old: p.old } : { eventType: p.eventType, new: p.new }) as MessageEvent
        messageFns.current.forEach((fn) => fn(e))
        if (e.eventType === 'INSERT' && e.new.direction === 'inbound' && soundRef.current) beep()
        refresh()
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'conversations' }, refresh)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'leads' }, refresh)
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') back()
        else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') lost()
      })

    window.addEventListener('offline', lost)
    window.addEventListener('online', back)
    return () => {
      window.removeEventListener('offline', lost)
      window.removeEventListener('online', back)
      supabase.removeChannel(channel)
    }
  }, [load, refresh])

  const totalUnread = useMemo(() => rows.reduce((n, r) => n + r.unread, 0), [rows])

  useEffect(() => {
    document.title = totalUnread > 0 ? `(${totalUnread}) CRM` : 'CRM'
  }, [totalUnread])

  const markRead = useCallback((conversationId: string) => {
    setRows((rs) => rs.map((r) => (r.conversation_id === conversationId ? { ...r, unread: 0 } : r)))
    supabase.rpc('mark_read', { conversation: conversationId }).then(({ error }) => error && refresh())
  }, [refresh])

  const value = useMemo<Ctx>(() => ({
    rows, loaded, totalUnread, names, reconnecting, sound, setSound, markRead,
    onMessage: (fn) => {
      messageFns.current.add(fn)
      return () => messageFns.current.delete(fn)
    },
    onReconnect: (fn) => {
      reconnectFns.current.add(fn)
      return () => reconnectFns.current.delete(fn)
    },
  }), [rows, loaded, totalUnread, names, reconnecting, sound, setSound, markRead])

  return <InboxContext.Provider value={value}>{children}</InboxContext.Provider>
}

export function useInbox() {
  const ctx = useContext(InboxContext)
  if (!ctx) throw new Error('useInbox outside InboxProvider')
  return ctx
}
