// Admin area: side menu on desktop, a tab strip on mobile, and the selected admin page.
import { NavLink, Outlet } from 'react-router-dom'
import { useIsMobile } from '../lib/useIsMobile'

const PAGES = [
  ['users', 'Users'],
  ['stages', 'Pipeline stages'],
  ['whatsapp', 'WhatsApp'],
  ['data', 'Data and retention'],
] as const

export default function AdminLayout() {
  const mobile = useIsMobile()
  if (mobile) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12, flex: 1, minHeight: 0 }}>
        <nav className="seg" aria-label="Admin" style={{ overflowX: 'auto', alignSelf: 'stretch', flex: 'none' }}>
          {PAGES.map(([to, label]) => (
            <NavLink key={to} to={to} className={({ isActive }) => (isActive ? 'on' : '')} style={{ whiteSpace: 'nowrap' }}>{label}</NavLink>
          ))}
        </nav>
        <Outlet />
      </div>
    )
  }
  return (
    <section className="pane app-pane adm" aria-label="Admin" style={{ flexDirection: 'row' }}>
      <nav className="subnav" aria-label="Admin">
        <span className="k">Admin</span>
        {PAGES.map(([to, label]) => (
          <NavLink key={to} to={to} className={({ isActive }) => (isActive ? 'on' : '')}>{label}</NavLink>
        ))}
      </nav>
      <div className="adm-main" style={{ overflow: 'auto' }}><Outlet /></div>
    </section>
  )
}
