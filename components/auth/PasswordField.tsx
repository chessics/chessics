'use client'

import { useState } from 'react'
import s from './auth.module.css'

export default function PasswordField({ label = 'Password', value, onChange, disabled, autoComplete, hint, minLength, invalid }: {
  label?: string
  value: string
  onChange: (v: string) => void
  disabled: boolean
  autoComplete: 'new-password' | 'current-password'
  hint?: string
  minLength?: number
  invalid?: boolean
}) {
  const [shown, setShown] = useState(false)
  return (
    <div className={s.field}>
      <div className={s.labelRow}>
        <label htmlFor="auth-password">{label}</label>
        {hint && <span id="auth-password-hint">{hint}</span>}
      </div>
      <div className={s.password}>
        <input
          type={shown ? 'text' : 'password'}
          aria-describedby={[invalid && 'auth-error', hint && 'auth-password-hint'].filter(Boolean).join(' ') || undefined}
          aria-invalid={invalid || undefined}
          autoComplete={autoComplete}
          autoCapitalize="none"
          spellCheck={false}
          id="auth-password"
          name="password"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          required
          minLength={minLength}
          disabled={disabled}
          className={s.input}
        />
        <button type="button" className={s.reveal} onClick={() => setShown((v) => !v)} aria-label={shown ? 'Hide password' : 'Show password'}>
          {shown ? 'Hide' : 'Show'}
        </button>
      </div>
    </div>
  )
}
