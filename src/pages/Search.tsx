// Search all messages (flow 4). The query lives in the URL (?q=) so Back from a result returns to it.
import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { initials } from '../components/AppShell'
import { IconClose, IconPerson, IconSearch } from '../components/icons'
import { contactName } from '../inbox/InboxProvider'
import { Highlight } from '../lib/highlight'
import { supabase } from '../lib/supabase'
import { dateTime } from '../lib/time'

const PAGE = 30
const MIN_CHARS = 2

type Hit = {
  message_id: string
  conversation_id: string
  phone: string
  profile_name: string | null
  direction: 'inbound' | 'outbound'
  created_at: string
  snippet: string
}

export default function Search() {
  const [params, setParams] = useSearchParams()
  const q = (params.get('q') ?? '').trim()
  const [input, setInput] = useState(params.get('q') ?? '')
  const [hits, setHits] = useState<Hit[]>([])
  const [more, setMore] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(false)
  const current = useRef('') // the query the visible results belong to; late answers for older queries are dropped
  const timer = useRef<number | undefined>(undefined)

  const run = useCallback(async (query: string, after?: Hit) => {
    current.current = query
    setLoading(true)
    setError(false)
    const { data, error } = await supabase.rpc('search_messages', {
      q: query, cursor_at: after?.created_at ?? null, cursor_id: after?.message_id ?? null, page_size: PAGE,
    })
    if (current.current !== query) return
    setLoading(false)
    if (error) return setError(true)
    const page = data as Hit[]
    setHits((l) => (after ? [...l, ...page] : page))
    setMore(page.length === PAGE)
  }, [])

  useEffect(() => {
    if (q.length < MIN_CHARS) {
      current.current = ''
      setHits([])
      setMore(false)
      setLoading(false)
      setError(false)
      return
    }
    setHits([])
    run(q)
  }, [q, run])

  function onChange(value: string) {
    setInput(value)
    clearTimeout(timer.current)
    timer.current = window.setTimeout(() => setParams(value.trim() ? { q: value } : {}, { replace: true }), 300)
  }

  function clear() {
    clearTimeout(timer.current)
    setInput('')
    setParams({}, { replace: true })
  }

  const searching = q.length >= MIN_CHARS
  const empty = searching && !loading && !error && hits.length === 0

  return (
    <section className="pane app-pane" aria-label="Search" style={{ overflow: 'auto' }}>
      <div style={{ padding: '16px 20px 8px' }}>
        <div className="sbar" role="search">
          <IconSearch />
          <input type="search" aria-label="Search messages" placeholder="Search messages" value={input} autoFocus
            onChange={(e) => onChange(e.target.value)} />
          {input && (
            <button className="clear" type="button" aria-label="Clear search" onClick={clear}><IconClose /></button>
          )}
        </div>
      </div>

      {!searching && (
        <div className="state" role="status">
          <p className="sub" style={{ margin: 0 }}>{input.trim().length === 1 ? 'Type at least 2 characters.' : 'Type to search all chats.'}</p>
        </div>
      )}

      {searching && (
        <div className="results" aria-live="polite">
          {hits.map((h) => {
            const name = contactName(h)
            return (
              <Link key={h.message_id} className="res" to={`/c/${h.conversation_id}?m=${h.message_id}`}>
                <span className="cava" aria-hidden="true">{h.profile_name ? initials(h.profile_name) : <IconPerson />}</span>
                <div style={{ minWidth: 0 }}>
                  <div className="res-head">
                    <span className="name" style={{ fontSize: 14 }}>{name}</span>
                    <span className={h.direction === 'outbound' ? 'dir staff' : 'dir'}>{h.direction === 'outbound' ? 'Staff' : 'Customer'}</span>
                  </div>
                  <p className="snip"><Highlight text={h.snippet} /></p>
                </div>
                <span className="when">{dateTime(h.created_at)}</span>
              </Link>
            )
          })}

          {loading && [0, 1, 2, 3].map((i) => (
            <div className="skel" key={i} aria-hidden="true">
              <i style={{ width: 40, height: 40 }} />
              <i style={{ height: 40, borderRadius: 12 }} />
            </div>
          ))}

          {more && !loading && (
            <button className="btn btn-ghost" type="button" style={{ width: 'auto', alignSelf: 'center', padding: '0 24px' }}
              onClick={() => run(q, hits[hits.length - 1])}>Load more</button>
          )}
        </div>
      )}

      {empty && (
        <div className="state" role="status">
          <p className="sub" style={{ margin: 0 }}>No messages match '{q}'. Check the spelling or try fewer words.</p>
        </div>
      )}

      {error && (
        <div className="state" role="alert">
          <p className="sub" style={{ margin: 0 }}>Search failed. Try again.</p>
          <button className="btn btn-ghost" type="button" style={{ width: 'auto', padding: '0 24px' }}
            onClick={() => run(q, hits.length ? hits[hits.length - 1] : undefined)}>Retry</button>
        </div>
      )}
    </section>
  )
}
