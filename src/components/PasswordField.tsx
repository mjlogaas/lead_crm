import { useState, type InputHTMLAttributes } from 'react'
import { IconEye, IconEyeOff } from './icons'

// Password input with a show/hide toggle.
export function PasswordField(props: InputHTMLAttributes<HTMLInputElement>) {
  const [shown, setShown] = useState(false)
  return (
    <div className="pw">
      <input {...props} className={`input ${props.className ?? ''}`} type={shown ? 'text' : 'password'} />
      <button className="icon-btn" type="button" aria-label={shown ? 'Hide password' : 'Show password'} onClick={() => setShown(!shown)}>
        {shown ? <IconEyeOff /> : <IconEye />}
      </button>
    </div>
  )
}
