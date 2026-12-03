import { useEffect, useState } from 'react'
import { supabase } from './lib/supabase'

// Phase 0 smoke test: proves env vars and the Supabase connection. Replaced by the app shell in Phase 1.
export default function App() {
  const [status, setStatus] = useState('Connecting to Supabase...')

  useEffect(() => {
    supabase.rpc('ping').then(({ data, error }) => {
      setStatus(error ? `Supabase error: ${error.message}` : `Supabase OK. Database time: ${data}`)
    })
  }, [])

  return (
    <main style={{ padding: 'var(--space-6)' }}>
      <h1>CRM</h1>
      <p>{status}</p>
    </main>
  )
}
