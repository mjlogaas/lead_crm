// Shared admin pieces: modal dialog, short toast, and the Edge Function caller that returns a readable error.
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { supabase } from '../lib/supabase'

export function Dialog({ title, children, onClose }: { title: string; children: ReactNode; onClose: () => void }) {
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    box.current?.querySelector<HTMLElement>('input, select, button.btn-primary, button.btn-danger')?.focus()
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    document.addEventListener('keydown', esc)
    return () => document.removeEventListener('keydown', esc)
  }, [onClose])
  return (
    <>
      <div className="scrim" aria-hidden="true" onClick={onClose} style={{ position: 'fixed', zIndex: 40 }} />
      <div className="dialog" role="dialog" aria-modal="true" aria-label={title} ref={box}
        style={{ position: 'fixed', zIndex: 41, width: 'min(460px, calc(100vw - 32px))', maxHeight: 'calc(100dvh - 32px)', overflow: 'auto' }}>
        <h1 className="h2" style={{ margin: 0 }}>{title}</h1>
        {children}
      </div>
    </>
  )
}

export function DialogActions({ children }: { children: ReactNode }) {
  return <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', flexWrap: 'wrap' }}>{children}</div>
}

export function useToast() {
  const [text, setText] = useState<string | null>(null)
  const timer = useRef<number | undefined>(undefined)
  useEffect(() => () => clearTimeout(timer.current), [])
  const show = (t: string) => {
    clearTimeout(timer.current)
    setText(t)
    timer.current = window.setTimeout(() => setText(null), 5000)
  }
  const node = text && <div className="toast" role="status" style={{ position: 'fixed', zIndex: 60 }}>{text}</div>
  return { show, node }
}

// Calls an admin Edge Function. Returns null on success or the function's error text.
export async function callAdmin(fn: 'admin-users' | 'admin-data', body: Record<string, unknown>) {
  const { data, error } = await supabase.functions.invoke(fn, { body })
  if (error) {
    const msg = await (error as { context?: Response }).context?.json?.().then((j: { error?: string }) => j.error).catch(() => null)
    return msg ?? 'Something went wrong. Try again.'
  }
  return (data as { error?: string })?.error ?? null
}

export const cancelBtn = { width: 'auto', padding: '0 18px' } as const
