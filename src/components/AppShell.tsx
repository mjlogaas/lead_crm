import { useEffect, useRef, useState } from 'react'
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom'
import { useAuth } from '../auth/AuthProvider'
import { useIsMobile } from '../lib/useIsMobile'
import { IconChevron, IconInbox, IconPipeline, IconSearch, IconSettings, IconSignOut, IconSound } from './icons'
import { useInbox } from '../inbox/InboxProvider'
import { fetchWhatsAppStatus } from '../admin/WhatsAppPage'

// Admins only: true while WhatsApp has a problem. Checked on load and every 5 minutes.
function useWhatsAppProblem(isAdmin: boolean) {
  const [problem, setProblem] = useState(false)
  useEffect(() => {
    if (!isAdmin) return
    const check = () => fetchWhatsAppStatus().then((s) => setProblem(!!s?.problem))
    check()
    const t = window.setInterval(check, 300_000)
    return () => clearInterval(t)
  }, [isAdmin])
  return problem
}

const dot = <span aria-label="WhatsApp problem" style={{ position: 'absolute', top: 6, right: 14, width: 9, height: 9, borderRadius: 999, background: 'var(--danger)', boxShadow: '0 0 0 2px var(--surface-card)' }} />

export function initials(name: string) {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]!.toUpperCase()).join('')
}

const TITLES: Record<string, string> = { '/': 'Inbox', '/c': 'Inbox', '/pipeline': 'Pipeline', '/search': 'Search', '/admin': 'Admin' }

function UserMenu({ compact, problem }: { compact: boolean; problem: boolean }) {
  const { profile, signOut } = useAuth()
  const { sound, setSound } = useInbox()
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  const location = useLocation()

  useEffect(() => setOpen(false), [location.pathname])
  useEffect(() => {
    if (!open) return
    const close = (e: MouseEvent | KeyboardEvent) => {
      if (e instanceof KeyboardEvent ? e.key === 'Escape' : !ref.current?.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', close)
    document.addEventListener('keydown', close)
    return () => {
      document.removeEventListener('mousedown', close)
      document.removeEventListener('keydown', close)
    }
  }, [open])

  if (!profile) return null
  return (
    <div ref={ref} style={{ position: compact ? 'static' : 'relative' }}>
      <button className="user-btn" type="button" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(!open)}
        aria-label={compact ? `User menu, ${profile.name}` : undefined} style={compact ? { padding: '0 4px' } : undefined}>
        <span className="avatar" aria-hidden="true">{initials(profile.name)}</span>
        {!compact && <>{profile.name}<IconChevron up={open} /></>}
      </button>
      {open && (
        <div className="menu" role="menu" aria-label="User menu" style={compact ? { top: 60, right: 8, zIndex: 20 } : { top: 52, right: 0, zIndex: 20 }}>
          <div className="menu-head">
            <span style={{ fontSize: 14, fontWeight: 500 }}>{profile.name}</span>
            <span className="help">{profile.email}</span>
            <span className="role" style={{ marginTop: 6 }}>{profile.role === 'admin' ? 'Admin' : 'Agent'}</span>
          </div>
          <div style={{ height: 1, background: 'var(--line)', margin: '4px 0' }} />
          {compact && profile.role === 'admin' && (
            <Link className="menu-item" role="menuitem" to="/admin"><IconSettings />Admin{problem && <span className="warn-dot" style={{ marginLeft: 'auto' }}>WhatsApp</span>}</Link>
          )}
          <button className="menu-item" role="menuitemcheckbox" aria-checked={sound} type="button" onClick={() => setSound(!sound)}
            style={{ border: 0, background: 'transparent', font: 'inherit', width: '100%', cursor: 'pointer' }}>
            <IconSound on={sound} />Message sound: {sound ? 'On' : 'Off'}
          </button>
          <button className="menu-item" role="menuitem" type="button" onClick={signOut}
            style={{ border: 0, background: 'transparent', font: 'inherit', width: '100%', cursor: 'pointer' }}>
            <IconSignOut />Sign out
          </button>
        </div>
      )}
    </div>
  )
}

// Signed-in layout: header + left rail on desktop, header + bottom tab bar on mobile.
export function AppShell() {
  const { profile } = useAuth()
  const mobile = useIsMobile()
  const location = useLocation()
  const { totalUnread } = useInbox()
  const isAdmin = profile?.role === 'admin'
  const problem = useWhatsAppProblem(isAdmin)
  const inChat = location.pathname.startsWith('/c/')
  const inboxClass = ({ isActive }: { isActive: boolean }) => (isActive || inChat ? 'active' : '')

  // A chat or a lead takes the whole phone screen.
  if (mobile && (inChat || /^\/pipeline\/[^/]+/.test(location.pathname))) return <div className="mob app-mob"><Outlet /></div>

  if (mobile) {
    const title = TITLES['/' + location.pathname.split('/')[1]] ?? 'Sales CRM'
    return (
      <div className="mob app-mob">
        <header className="mob-head" style={{ paddingLeft: 16, position: 'relative' }}>
          <h1 className="h2" style={{ flex: 1 }}>{title}</h1>
          <Link className="icon-btn plain-btn" to="/search" aria-label="Search" style={{ position: 'static', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>
            <IconSearch size={20} />
          </Link>
          <UserMenu compact problem={problem} />
        </header>
        <div className="mob-body"><Outlet /></div>
        <nav className="tabbar" aria-label="Main">
          <NavLink className="tab" to="/" end>Inbox{totalUnread > 0 && <span className="count" style={{ marginLeft: 6 }}>{totalUnread}</span>}</NavLink>
          <NavLink className="tab" to="/pipeline">Pipeline</NavLink>
          <NavLink className="tab" to="/search">Search</NavLink>
        </nav>
      </div>
    )
  }

  return (
    <div className="crm app-crm">
      <header className="topbar">
        <div className="wordmark"><span className="dot" />Sales CRM</div>
        <Link className="search" role="search" to="/search" style={{ textDecoration: 'none', color: 'var(--ink-muted)' }}>
          <IconSearch /><span>Search messages</span>
        </Link>
        {totalUnread > 0 && (
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12, fontWeight: 500, color: 'var(--ink-muted)' }}>
            Unread <span className="count">{totalUnread}</span>
          </span>
        )}
        <UserMenu compact={false} problem={problem} />
      </header>
      <div className="crm-body">
        <nav className="rail" aria-label="Main">
          <NavLink to="/" end className={inboxClass}><IconInbox />Inbox</NavLink>
          <NavLink to="/pipeline"><IconPipeline />Pipeline</NavLink>
          <NavLink to="/search"><IconSearch size={20} />Search</NavLink>
          {isAdmin && <NavLink to="/admin" style={{ position: 'relative' }}><IconSettings />Admin{problem && dot}</NavLink>}
        </nav>
        <Outlet />
      </div>
    </div>
  )
}
