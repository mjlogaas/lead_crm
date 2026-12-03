// Pipeline: owner filter, Board (drag cards between stages) or List (inline stage and owner), lead detail beside it.
import { useMemo, useState, type DragEvent } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useAuth } from '../auth/AuthProvider'
import { initials } from '../components/AppShell'
import { IconArrowDown } from '../components/icons'
import { contactName, useInbox, type InboxRow } from '../inbox/InboxProvider'
import LeadDetail from '../leads/LeadDetail'
import { useMoveLead } from '../leads/useMoveLead'
import { ago, dateTime, rowTime } from '../lib/time'
import { useIsMobile } from '../lib/useIsMobile'
import { typeIcon, typeLabel } from './Inbox'

const FILTER_KEY = 'crm.pipelineFilter' // per browser session
const viewKey = (uid: string) => `crm.pipelineView.${uid}` // per user

function Owner({ r }: { r: InboxRow }) {
  return r.owner_name
    ? <span className="mini-ava" title={`Owner ${r.owner_name}`}>{initials(r.owner_name)}</span>
    : <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 11, color: 'var(--ink-muted)' }}><span className="no-owner" aria-hidden="true" />Unassigned</span>
}

function Card({ r, onDragStart, onDragEnd }: { r: InboxRow; onDragStart?: (e: DragEvent) => void; onDragEnd?: () => void }) {
  const { profile } = useAuth()
  const type = r.last_type ?? 'text'
  const you = r.last_direction === 'outbound' && r.last_sender_id === profile?.id ? 'You: ' : ''
  return (
    <Link className="lcard" to={`/pipeline/${r.lead_id}`} draggable={!!onDragStart} onDragStart={onDragStart} onDragEnd={onDragEnd}>
      <div className="lcard-top">
        <span className="name">{contactName(r)}</span>
        {r.unread > 0 && <span className="udot" role="img" aria-label="Unread" />}
      </div>
      <span className="lcard-prev" style={type !== 'text' ? { display: 'flex', alignItems: 'center', gap: 4 } : undefined}>
        {typeIcon(type)}{you}{r.last_text ?? (type === 'text' ? '' : typeLabel(type))}
      </span>
      <div className="lcard-foot"><span className="time">{ago(r.last_message_at)}</span><Owner r={r} /></div>
    </Link>
  )
}

function Board({ leads, mobile }: { leads: InboxRow[]; mobile: boolean }) {
  const { stages } = useInbox()
  const { move, ui } = useMoveLead()
  const [dragging, setDragging] = useState<InboxRow | null>(null)
  const [over, setOver] = useState<number | null>(null)
  const [tab, setTab] = useState<number | null>(() => Number(sessionStorage.getItem('crm.pipelineTab')) || null)

  if (mobile) {
    const current = stages.find((s) => s.id === tab) ?? stages[0]
    const pick = (id: number) => { setTab(id); sessionStorage.setItem('crm.pipelineTab', String(id)) }
    const inStage = leads.filter((r) => r.stage_id === current?.id)
    return (
      <>
        <nav className="stage-tabs" aria-label="Stages" style={{ margin: '-12px -12px 0', flex: 'none' }}>
          {stages.map((s) => (
            <a key={s.id} href="#" className={s.id === current?.id ? 'on' : undefined} aria-current={s.id === current?.id ? 'true' : undefined}
              onClick={(e) => { e.preventDefault(); pick(s.id) }}>
              {s.name}<span className="n" style={{ background: 'transparent' }}>{leads.filter((r) => r.stage_id === s.id).length}</span>
            </a>
          ))}
        </nav>
        <section className="col" aria-label={current?.name} style={{ flex: 1, overflow: 'auto', padding: '12px 0 0', background: 'transparent' }}>
          {inStage.length ? inStage.map((r) => <Card key={r.lead_id} r={r} />) : <div className="empty-col">No leads in this stage.</div>}
        </section>
      </>
    )
  }

  function drop(stageId: number) {
    if (dragging) move(dragging, stageId)
    setDragging(null)
    setOver(null)
  }

  return (
    <div className="board" style={{ gridTemplateColumns: `repeat(${stages.length}, minmax(220px, 1fr))` }}>
      {stages.map((s) => {
        const inStage = leads.filter((r) => r.stage_id === s.id)
        const cls = dragging && over === s.id && dragging.stage_id !== s.id ? 'col drop' : 'col'
        return (
          <section key={s.id} className={cls} aria-label={`${s.name}, ${inStage.length === 1 ? '1 lead' : `${inStage.length} leads`}`} style={{ overflow: 'auto' }}
            onDragOver={(e) => { if (dragging) { e.preventDefault(); setOver(s.id) } }}
            onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setOver(null) }}
            onDrop={(e) => { e.preventDefault(); drop(s.id) }}>
            <div className="col-head"><span className="col-name">{s.name}</span><span className="n">{inStage.length}</span></div>
            {inStage.length ? inStage.map((r) => (
              <Card key={r.lead_id} r={r}
                onDragStart={(e) => { e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', r.lead_id!); setDragging(r) }}
                onDragEnd={() => { setDragging(null); setOver(null) }} />
            )) : <div className="empty-col">No leads in this stage.</div>}
          </section>
        )
      })}
      {ui}
    </div>
  )
}

function List({ leads, mobile }: { leads: InboxRow[]; mobile: boolean }) {
  const { profile } = useAuth()
  const { stages, staff } = useInbox()
  const { move, setOwner, ui } = useMoveLead()
  const [sort, setSort] = useState<{ key: 'last' | 'created'; desc: boolean }>({ key: 'last', desc: true })
  const owners = staff.filter((p) => p.status === 'active')

  const sorted = useMemo(() => {
    const k = sort.key === 'last' ? 'last_message_at' : 'lead_created_at'
    return [...leads].sort((a, b) => {
      const d = (Date.parse(a[k] ?? '') || 0) - (Date.parse(b[k] ?? '') || 0)
      return sort.desc ? -d : d
    })
  }, [leads, sort])

  const stageSelect = (r: InboxRow) => (
    <select className="select-sm" aria-label={`Stage for ${contactName(r)}`} value={r.stage_id ?? ''} onChange={(e) => move(r, Number(e.target.value))}>
      {stages.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
    </select>
  )
  const ownerSelect = (r: InboxRow) => (
    <select className="select-sm" aria-label={`Owner for ${contactName(r)}`} value={r.owner_id ?? ''}
      onChange={(e) => setOwner(r, e.target.value || null, e.target.selectedOptions[0]!.text)}>
      {owners.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
      {r.owner_id && !owners.some((p) => p.id === r.owner_id) && <option value={r.owner_id}>{r.owner_name}</option>}
      <option value="">Unassigned</option>
    </select>
  )
  const you = (r: InboxRow) => r.owner_id && r.owner_id === profile?.id && <span className="you" style={{ marginLeft: 6 }}>Assigned to you</span>

  if (mobile) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        {sorted.map((r) => (
          <div key={r.lead_id} className="lcard">
            <div className="lcard-top"><Link className="name" to={`/pipeline/${r.lead_id}`} style={{ color: 'var(--ink)' }}>{contactName(r)}</Link>{you(r)}</div>
            <span className="help">+{r.phone} · Last message {rowTime(r.last_message_at)}</span>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>{stageSelect(r)}{ownerSelect(r)}</div>
          </div>
        ))}
        {!sorted.length && <div className="empty-col">No leads match this filter.</div>}
        {ui}
      </div>
    )
  }

  const head = (key: 'last' | 'created', label: string) => (
    <th scope="col" aria-sort={sort.key === key ? (sort.desc ? 'descending' : 'ascending') : undefined}>
      <button type="button" onClick={() => setSort({ key, desc: sort.key === key ? !sort.desc : true })} style={sort.key === key ? undefined : { color: 'var(--ink-muted)' }}>
        {label}{sort.key === key && <span style={{ display: 'inline-flex', transform: sort.desc ? undefined : 'rotate(180deg)' }}><IconArrowDown /></span>}
      </button>
    </th>
  )

  return (
    <section className="pane" aria-label="Leads" style={{ flex: 1, minHeight: 0, position: 'relative' }}>
      <div className="tbl-wrap">
        <table className="tbl">
          <thead>
            <tr><th scope="col">Name</th><th scope="col">Phone</th><th scope="col">Stage</th><th scope="col">Owner</th>{head('last', 'Last message')}{head('created', 'Created')}</tr>
          </thead>
          <tbody>
            {sorted.map((r) => (
              <tr key={r.lead_id}>
                <td><Link className="rowlink" to={`/pipeline/${r.lead_id}`}>{contactName(r)}</Link>{you(r)}</td>
                <td>+{r.phone}</td>
                <td>{stageSelect(r)}</td>
                <td>{ownerSelect(r)}</td>
                <td>{r.last_message_at ? rowTime(r.last_message_at) : ''}</td>
                <td>{r.lead_created_at ? dateTime(r.lead_created_at).split(',')[0] : ''}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {!sorted.length && <div className="state app-state"><p className="sub" style={{ margin: 0 }}>No leads match this filter.</p></div>}
      </div>
      {ui}
    </section>
  )
}

export default function Pipeline() {
  const { leadId } = useParams()
  const mobile = useIsMobile()
  const { profile } = useAuth()
  const { rows, staff, loaded } = useInbox()
  const [filter, setFilterState] = useState(() => sessionStorage.getItem(FILTER_KEY) ?? 'all')
  const [view, setViewState] = useState<'board' | 'list'>(() => (localStorage.getItem(viewKey(profile!.id)) === 'list' ? 'list' : 'board'))

  const setFilter = (f: string) => { sessionStorage.setItem(FILTER_KEY, f); setFilterState(f) }
  const setView = (v: 'board' | 'list') => { localStorage.setItem(viewKey(profile!.id), v); setViewState(v) }

  const leads = useMemo(() => rows.filter((r) => r.lead_id && (
    filter === 'all' || (filter === 'mine' ? r.owner_id === profile?.id : filter === 'none' ? !r.owner_id : r.owner_id === filter)
  )), [rows, filter, profile?.id])
  const unassigned = rows.filter((r) => r.lead_id && !r.owner_id).length
  const agents = staff.filter((p) => p.status === 'active' && p.role === 'agent')

  if (mobile && leadId) return <LeadDetail key={leadId} leadId={leadId} variant="page" />

  const seg = (value: string, label: string) => (
    <button type="button" className={filter === value ? 'on' : undefined} aria-pressed={filter === value} onClick={() => setFilter(value)}>{label}</button>
  )

  return (
    <>
      <main className="main-col" style={mobile ? { flex: 1, minHeight: 0 } : undefined}>
        <div className="toolbar">
          {!mobile && <h1 className="h1">Pipeline</h1>}
          <div className="seg" role="group" aria-label="Owner filter">
            {seg('all', 'All')}{seg('mine', 'Mine')}{seg('none', 'Unassigned')}
            <label htmlFor="agent-f" style={{ position: 'absolute', width: 1, height: 1, overflow: 'hidden', clip: 'rect(0 0 0 0)' }}>Agent</label>
            <select id="agent-f" value={agents.some((a) => a.id === filter) ? filter : ''} onChange={(e) => setFilter(e.target.value || 'all')}
              style={agents.some((a) => a.id === filter) ? { background: 'var(--slate)', color: 'var(--cream)' } : undefined}>
              <option value="">Agent</option>
              {agents.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
            </select>
          </div>
          <div className="seg" role="group" aria-label="View">
            <button type="button" className={view === 'board' ? 'on' : undefined} aria-pressed={view === 'board'} onClick={() => setView('board')}>Board</button>
            <button type="button" className={view === 'list' ? 'on' : undefined} aria-pressed={view === 'list'} onClick={() => setView('list')}>List</button>
          </div>
        </div>
        {profile?.role === 'admin' && unassigned > 0 && (
          <div className="banner" role="status" style={{ background: '#ffe6c4' }}>
            <span>{unassigned === 1 ? '1 lead has' : `${unassigned} leads have`} no owner. No active agent was available, or the owner was removed. Use the Unassigned filter to assign them.</span>
          </div>
        )}
        {!loaded ? <div className="state app-state"><p className="sub" style={{ margin: 0 }}>Loading...</p></div>
          : view === 'board' ? <Board leads={leads} mobile={mobile} /> : <List leads={leads} mobile={mobile} />}
      </main>
      {leadId && <LeadDetail key={leadId} leadId={leadId} variant="drawer" />}
    </>
  )
}
