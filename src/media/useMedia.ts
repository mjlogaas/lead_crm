// Loads the stored-file row for one message and keeps it fresh while the download from WhatsApp is still running.
import { useCallback, useEffect, useRef, useState } from 'react'
import { supabase } from '../lib/supabase'

export type MediaRow = {
  id: string
  status: 'pending' | 'stored' | 'failed'
  mime_type: string | null
  size: number | null
  storage_key: string | null
  error: string | null
}
export type MediaState = 'loading' | 'ready' | 'failed'

export const TOO_LARGE = 'File too large' // set by the whatsapp-webhook function; retrying cannot help
const POLL_MS = 5000
const GIVE_UP_MS = 5 * 60_000

// Short-lived link to a private file. `download` makes the browser save it under that name.
export async function signedUrl(key: string, download?: string) {
  const { data, error } = await supabase.storage.from('media').createSignedUrl(key, 300, download ? { download } : undefined)
  if (error || !data) throw error ?? new Error('No link')
  return data.signedUrl
}

export async function messageMediaUrl(messageId: string, download?: string) {
  const { data } = await supabase.from('media').select('storage_key').eq('message_id', messageId).limit(1)
  const key = data?.[0]?.storage_key
  if (!key) throw new Error('Not stored')
  return signedUrl(key, download)
}

export function useMedia(messageId: string) {
  const [media, setMedia] = useState<MediaRow | null>(null)
  const [loaded, setLoaded] = useState(false)
  const [stuck, setStuck] = useState(false) // still pending after GIVE_UP_MS: stop showing a spinner
  const [round, setRound] = useState(0)
  const since = useRef(Date.now())

  useEffect(() => {
    let cancelled = false
    let timer: number | undefined
    const load = async () => {
      const { data } = await supabase.from('media').select('id, status, mime_type, size, storage_key, error')
        .eq('message_id', messageId).limit(1)
      if (cancelled) return
      const row = (data?.[0] as MediaRow | undefined) ?? null
      setMedia(row)
      setLoaded(true)
      if (row?.status === 'pending') {
        if (Date.now() - since.current > GIVE_UP_MS) setStuck(true)
        else timer = window.setTimeout(load, POLL_MS)
      }
    }
    load()
    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [messageId, round])

  const state: MediaState = !loaded ? 'loading'
    : !media ? 'failed'
    : media.status === 'stored' ? 'ready'
    : media.status === 'failed' || stuck ? 'failed'
    : 'loading'
  const retryable = state === 'failed' && !!media && media.error !== TOO_LARGE

  const retry = useCallback(async () => {
    if (!media) return
    if (media.status === 'failed') {
      const { error } = await supabase.rpc('retry_media', { media_id: media.id })
      if (error) return
      setMedia({ ...media, status: 'pending', error: null })
    }
    since.current = Date.now()
    setStuck(false)
    setRound((r) => r + 1)
  }, [media])

  return { media, state, retryable, retry }
}
