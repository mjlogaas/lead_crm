import type { ReactNode } from 'react'

// Two-panel layout of the auth screens: form card plus the dark brand panel.
export function AuthLayout({ children, line = 'Every customer chat in one shared inbox.', asideFirst = false }: {
  children: ReactNode
  line?: string
  asideFirst?: boolean
}) {
  const aside = (
    <section className="aside" aria-label="About the app">
      <div className="glow" />
      <div className="wordmark"><span className="dot" />Sales CRM</div>
      <p className="aside-line">{line}</p>
      <div className="pills"><span className="pill">Inbox</span><span className="pill">Pipeline</span><span className="pill">Search</span></div>
    </section>
  )
  return (
    <div className="shell auth-page">
      {asideFirst && aside}
      <main className="main">{children}</main>
      {!asideFirst && aside}
    </div>
  )
}
