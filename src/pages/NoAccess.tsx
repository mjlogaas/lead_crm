import { Link } from 'react-router-dom'
import { IconLock } from '../components/icons'

// Shown when an agent opens an admin URL (flows-06).
export default function NoAccess() {
  return (
    <section className="pane app-pane" aria-label="No access">
      <div className="state app-state" role="alert">
        <span className="badge-ic"><IconLock size={24} className="" /></span>
        <h1 className="h2">You do not have access.</h1>
        <p className="sub" style={{ maxWidth: 280 }}>Admin settings are for admins only. Ask an admin if you need access.</p>
        <Link className="btn btn-primary" to="/" style={{ width: 'auto', padding: '0 24px', marginTop: 8 }}>Go to inbox</Link>
      </div>
    </section>
  )
}
