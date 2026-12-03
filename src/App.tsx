import { useEffect, type ReactNode } from 'react'
import { BrowserRouter, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import { AuthProvider, useAuth } from './auth/AuthProvider'
import { authRedirect } from './lib/supabase'
import { AppShell } from './components/AppShell'
import SignIn from './pages/SignIn'
import Invite from './pages/Invite'
import ForgotPassword from './pages/ForgotPassword'
import ResetPassword from './pages/ResetPassword'
import Placeholder from './pages/Placeholder'
import NoAccess from './pages/NoAccess'
import AdminUsers from './pages/AdminUsers'
import Inbox from './pages/Inbox'
import Pipeline from './pages/Pipeline'
import { InboxProvider } from './inbox/InboxProvider'

// Email links can land on any URL (e.g. the Site URL); send them to the right page once.
function EmailLinkRedirect() {
  const navigate = useNavigate()
  const { pathname } = useLocation()
  useEffect(() => {
    if (authRedirect.type === 'invite' && pathname !== '/invite') navigate('/invite', { replace: true })
    if (authRedirect.type === 'recovery' && pathname !== '/reset-password') navigate('/reset-password', { replace: true })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  return null
}

function RequireAuth({ children }: { children: ReactNode }) {
  const { loading, session, profile } = useAuth()
  const location = useLocation()
  if (loading) return null
  if (!session) return <Navigate to="/sign-in" replace state={{ from: location.pathname + location.search }} />
  if (!profile) return null
  if (profile.status === 'invited') return <Navigate to="/invite" replace />
  return <>{children}</>
}

function RequireAdmin({ children }: { children: ReactNode }) {
  const { profile } = useAuth()
  return profile?.role === 'admin' ? <>{children}</> : <NoAccess />
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <EmailLinkRedirect />
        <Routes>
          <Route path="/sign-in" element={<SignIn />} />
          <Route path="/invite" element={<Invite />} />
          <Route path="/forgot-password" element={<ForgotPassword />} />
          <Route path="/reset-password" element={<ResetPassword />} />
          <Route element={<RequireAuth><InboxProvider><AppShell /></InboxProvider></RequireAuth>}>
            <Route index element={<Inbox />} />
            <Route path="c/:id" element={<Inbox />} />
            <Route path="pipeline" element={<Pipeline />} />
            <Route path="pipeline/:leadId" element={<Pipeline />} />
            <Route path="search" element={<Placeholder title="Search" phase={5} />} />
            <Route path="admin" element={<RequireAdmin><AdminUsers /></RequireAdmin>} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Route>
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  )
}
