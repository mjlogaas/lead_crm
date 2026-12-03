import type { ReactNode } from 'react'
import { AuthLayout } from './AuthLayout'
import { IconBrokenLink } from './icons'

// "Link expired" card used by Invite and Reset.
export function LinkInvalid({ message, line, children }: { message: string; line?: string; children: ReactNode }) {
  return (
    <AuthLayout line={line} asideFirst>
      <div className="card" role="region" aria-labelledby="li-title">
        <div className="badge-ic"><IconBrokenLink /></div>
        <div className="head">
          <h1 className="h1" id="li-title">Link expired</h1>
          <p className="sub">{message}</p>
        </div>
        {children}
      </div>
    </AuthLayout>
  )
}
