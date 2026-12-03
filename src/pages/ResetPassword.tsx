import { Link, useNavigate } from 'react-router-dom'
import { authRedirect, supabase } from '../lib/supabase'
import { useAuth } from '../auth/AuthProvider'
import { AuthLayout } from '../components/AuthLayout'
import { LinkInvalid } from '../components/LinkInvalid'
import { SetPasswordForm } from '../components/SetPasswordForm'

// Flow 1.3, steps 3-4: the email link signs the user in; a new password ends all other sessions.
export default function ResetPassword() {
  const { loading, session, profile, refreshProfile } = useAuth()
  const navigate = useNavigate()

  if (loading) return null
  if (authRedirect.error || !session || !profile) {
    return (
      <LinkInvalid message="This link is no longer valid.">
        <Link className="btn btn-primary" to="/forgot-password">Request a new link</Link>
        <div className="foot"><Link className="link" to="/sign-in">Back to sign in</Link></div>
      </LinkInvalid>
    )
  }

  async function save(password: string) {
    const { error } = await supabase.auth.updateUser({ password })
    if (error) return error.code === 'same_password' ? 'Choose a password you have not used before.' : error.message
    await supabase.auth.signOut({ scope: 'others' })
    if (profile?.status === 'invited') await supabase.rpc('accept_invite')
    await refreshProfile()
    navigate('/', { replace: true })
    return null
  }

  return (
    <AuthLayout asideFirst>
      <SetPasswordForm title="New password" sub="Choose a new password for your account." submitLabel="Save password" onSubmit={save} />
    </AuthLayout>
  )
}
