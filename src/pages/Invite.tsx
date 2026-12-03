import { Link, Navigate, useNavigate } from 'react-router-dom'
import { authRedirect, supabase } from '../lib/supabase'
import { useAuth } from '../auth/AuthProvider'
import { AuthLayout } from '../components/AuthLayout'
import { LinkInvalid } from '../components/LinkInvalid'
import { SetPasswordForm } from '../components/SetPasswordForm'

const LINE = 'Your admin added you to the team.'

// Flow 1.1: the invite email link signs the user in; they set a password and land on the Inbox.
export default function Invite() {
  const { loading, session, profile, refreshProfile } = useAuth()
  const navigate = useNavigate()

  if (loading) return null
  if (authRedirect.error || !session || !profile) {
    return (
      <LinkInvalid message="This invite link is no longer valid. Ask your admin for a new one." line={LINE}>
        <Link className="btn btn-ghost" to="/sign-in">Go to sign in</Link>
        <p className="help" style={{ margin: 0, textAlign: 'center' }}>Already set a password? Sign in with it.</p>
      </LinkInvalid>
    )
  }
  if (profile.status === 'active') return <Navigate to="/" replace />

  async function save(password: string) {
    const { error } = await supabase.auth.updateUser({ password })
    if (error) return error.code === 'weak_password' ? 'Choose a stronger password.' : error.message
    const { error: rpcError } = await supabase.rpc('accept_invite')
    if (rpcError) return 'Password saved, but your account could not be activated. Ask your admin.'
    await refreshProfile()
    navigate('/', { replace: true })
    return null
  }

  return (
    <AuthLayout line={LINE} asideFirst>
      <SetPasswordForm title={`Welcome, ${profile.name.split(' ')[0]}`} sub="Set a password to finish your account."
        email={profile.email} submitLabel="Set password" onSubmit={save} />
    </AuthLayout>
  )
}
