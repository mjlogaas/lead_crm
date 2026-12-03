// Full-screen image viewer: close (button or Escape), previous/next (buttons or arrow keys), zoom, download.
import { useEffect, useRef, useState } from 'react'
import { IconClose } from '../components/icons'
import type { Message } from '../inbox/InboxProvider'
import { messageMediaUrl } from './useMedia'

const btn = { width: 44, height: 44, borderRadius: 999, border: 0, background: 'rgba(255,255,255,.14)', color: '#fff', font: 'inherit', fontSize: 22, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' } as const

export function ImageViewer({ images, index, onClose }: { images: Message[]; index: number; onClose: () => void }) {
  const [i, setI] = useState(index)
  const [src, setSrc] = useState<string | null>(null)
  const [failed, setFailed] = useState(false)
  const [zoom, setZoom] = useState(1)
  const closeRef = useRef<HTMLButtonElement>(null)
  const current = images[i]

  useEffect(() => {
    let live = true
    setSrc(null)
    setFailed(false)
    setZoom(1)
    messageMediaUrl(current!.id).then((u) => live && setSrc(u), () => live && setFailed(true))
    return () => { live = false }
  }, [current])

  useEffect(() => {
    closeRef.current?.focus()
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
      else if (e.key === 'ArrowLeft') setI((n) => Math.max(0, n - 1))
      else if (e.key === 'ArrowRight') setI((n) => Math.min(images.length - 1, n + 1))
    }
    document.addEventListener('keydown', key)
    return () => document.removeEventListener('keydown', key)
  }, [images.length, onClose])

  async function download() {
    try {
      const a = document.createElement('a')
      a.href = await messageMediaUrl(current!.id, 'photo')
      a.click()
    } catch {
      setFailed(true)
    }
  }

  const zoomBy = (d: number) => setZoom((z) => Math.min(4, Math.max(1, +(z + d).toFixed(2))))

  return (
    <div role="dialog" aria-modal="true" aria-label="Photo viewer" onClick={onClose}
      style={{ position: 'fixed', inset: 0, zIndex: 50, background: 'rgba(20,22,28,.94)', display: 'flex', flexDirection: 'column' }}>
      <div onClick={(e) => e.stopPropagation()} style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', padding: 12 }}>
        <button type="button" style={btn} aria-label="Zoom out" onClick={() => zoomBy(-0.5)} disabled={zoom === 1}>−</button>
        <button type="button" style={btn} aria-label="Zoom in" onClick={() => zoomBy(0.5)} disabled={zoom === 4}>+</button>
        <button type="button" style={{ ...btn, width: 'auto', padding: '0 16px', fontSize: 14 }} onClick={download}>Download</button>
        <button type="button" style={btn} aria-label="Close" ref={closeRef} onClick={onClose}><IconClose /></button>
      </div>
      <div style={{ flex: 1, minHeight: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, padding: '0 8px 16px' }}>
        <button type="button" style={{ ...btn, visibility: i > 0 ? 'visible' : 'hidden' }} aria-label="Previous photo"
          onClick={(e) => { e.stopPropagation(); setI(i - 1) }}>‹</button>
        <div style={{ flex: 1, minWidth: 0, height: '100%', overflow: 'auto', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff' }}
          onWheel={(e) => zoomBy(e.deltaY < 0 ? 0.25 : -0.25)}>
          {failed ? <span>Could not load.</span> : !src ? <span>Loading...</span> : (
            <img src={src} alt={current!.text ?? 'Photo'} onClick={(e) => e.stopPropagation()}
              style={{ maxWidth: '100%', maxHeight: '100%', objectFit: 'contain', transform: `scale(${zoom})`, transformOrigin: 'center', transition: 'transform .15s' }} />
          )}
        </div>
        <button type="button" style={{ ...btn, visibility: i < images.length - 1 ? 'visible' : 'hidden' }} aria-label="Next photo"
          onClick={(e) => { e.stopPropagation(); setI(i + 1) }}>›</button>
      </div>
    </div>
  )
}
