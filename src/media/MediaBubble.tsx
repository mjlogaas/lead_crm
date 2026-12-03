// Body of a chat bubble for an image, voice note or document (flow 5).
import { useEffect, useLayoutEffect, useState } from 'react'
import { IconAlert, IconDoc, IconMic, IconPhoto } from '../components/icons'
import type { Message } from '../inbox/InboxProvider'
import { signedUrl, useMedia } from './useMedia'

const linkBtn = { border: 0, background: 'transparent', padding: 0, font: 'inherit', fontSize: 13, cursor: 'pointer', textDecoration: 'underline', color: 'inherit' } as const
const muted = { display: 'inline-flex', alignItems: 'center', gap: 6, color: 'var(--ink-muted)' } as const
const mutedBtn = { ...muted, border: 0, background: 'transparent', font: 'inherit', fontSize: 13, padding: 0, cursor: 'pointer', textAlign: 'left' } as const

let playing: HTMLAudioElement | null = null // one voice note at a time

function size(bytes: number | null) {
  if (!bytes) return ''
  return bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`
}

function Image({ m, storageKey, onOpen }: { m: Message; storageKey: string; onOpen: () => void }) {
  const [src, setSrc] = useState<string | null>(null)
  const [failed, setFailed] = useState(false)
  const [round, setRound] = useState(0)

  useEffect(() => {
    let live = true
    setFailed(false)
    signedUrl(storageKey).then((u) => live && setSrc(u), () => live && setFailed(true))
    return () => { live = false }
  }, [storageKey, round])

  if (failed) {
    return <button type="button" style={mutedBtn} onClick={() => setRound((r) => r + 1)}><IconAlert />Could not load. Tap to retry.</button>
  }
  if (!src) return <span style={{ ...muted, width: 200, height: 140, justifyContent: 'center', background: 'var(--surface-sunken)', borderRadius: 12 }}>Loading...</span>
  return (
    <button type="button" onClick={onOpen} aria-label={m.text ? `Open photo: ${m.text}` : 'Open photo'} style={{ border: 0, padding: 0, background: 'transparent', cursor: 'zoom-in', display: 'block' }}>
      <img src={src} alt={m.text ?? 'Photo'} loading="lazy" onError={() => setFailed(true)}
        style={{ display: 'block', maxWidth: 240, maxHeight: 280, borderRadius: 12, objectFit: 'cover' }} />
    </button>
  )
}

function Voice({ storageKey }: { storageKey: string }) {
  const [src, setSrc] = useState<string | null>(null)
  const [failed, setFailed] = useState(false)

  async function load() {
    setFailed(false)
    try {
      setSrc(await signedUrl(storageKey))
    } catch {
      setFailed(true)
    }
  }

  if (src) {
    return (
      <audio controls autoPlay src={src} style={{ maxWidth: '100%' }} onError={() => setFailed(true)}
        onPlay={(e) => {
          if (playing && playing !== e.currentTarget) playing.pause()
          playing = e.currentTarget
        }} />
    )
  }
  if (failed) return <button type="button" style={mutedBtn} onClick={load}><IconAlert />Could not load. Tap to retry.</button>
  return <button type="button" style={{ ...muted, color: 'var(--ink)', cursor: 'pointer', border: 0, background: 'transparent', font: 'inherit' }} onClick={load}><IconMic />Play voice message</button>
}

function Document({ m, storageKey, mime, bytes }: { m: Message; storageKey: string; mime: string | null; bytes: number | null }) {
  const [failed, setFailed] = useState(false)
  const [toast, setToast] = useState(false)
  const name = m.filename || 'Document'
  const pdf = mime === 'application/pdf'

  async function open() {
    setFailed(false)
    // A tab opened after an async call is blocked as a popup, so open it first and point it at the link afterwards.
    const tab = pdf ? window.open('about:blank', '_blank') : null
    try {
      const url = await signedUrl(storageKey, pdf ? undefined : name)
      if (tab) {
        tab.opener = null
        tab.location.href = url
      } else {
        const a = document.createElement('a')
        a.href = url
        a.click()
        setToast(true)
        window.setTimeout(() => setToast(false), 2500)
      }
    } catch {
      tab?.close()
      setFailed(true)
    }
  }

  return (
    <>
      <button type="button" onClick={open} style={{ display: 'inline-flex', alignItems: 'center', gap: 10, border: 0, background: 'transparent', font: 'inherit', cursor: 'pointer', padding: 0, textAlign: 'left', color: 'var(--ink)' }}>
        <IconDoc size={22} />
        <span style={{ display: 'flex', flexDirection: 'column', minWidth: 0 }}>
          <span style={{ overflowWrap: 'anywhere' }}>{name}</span>
          {size(bytes) && <span style={{ fontSize: 12, color: 'var(--ink-muted)' }}>{size(bytes)}</span>}
        </span>
      </button>
      {failed && <button type="button" style={{ ...mutedBtn, display: 'flex' }} onClick={open}><IconAlert />Could not load. Tap to retry.</button>}
      {toast && <div className="toast" role="status" style={{ position: 'fixed', zIndex: 60 }}>Download started</div>}
    </>
  )
}

export function MediaBubble({ m, onOpenImage, onSettle }: { m: Message; onOpenImage: () => void; onSettle: () => void }) {
  // Loading -> card/photo changes the height: let the chat keep itself pinned to the newest message.
  const { media, state, retryable, retry } = useMedia(m.id)
  useLayoutEffect(onSettle, [state, onSettle])
  const icon = m.type === 'image' ? <IconPhoto size={16} /> : m.type === 'audio' ? <IconMic size={16} /> : <IconDoc size={16} />

  let body
  if (state === 'loading') body = <span style={muted}>{icon}Loading...</span>
  else if (state === 'failed') {
    body = (
      <span style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
        <span style={muted}><IconAlert />Media unavailable</span>
        {retryable
          ? <button type="button" style={linkBtn} onClick={retry}>Retry</button>
          : <span style={{ fontSize: 13, color: 'var(--ink-muted)' }}>This file could not be saved from WhatsApp.</span>}
      </span>
    )
  } else if (m.type === 'image') body = <Image m={m} storageKey={media!.storage_key!} onOpen={onOpenImage} />
  else if (m.type === 'audio') body = <Voice storageKey={media!.storage_key!} />
  else body = <Document m={m} storageKey={media!.storage_key!} mime={media!.mime_type} bytes={media!.size} />

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
      {body}
      {m.text && <div style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{m.text}</div>}
    </div>
  )
}
