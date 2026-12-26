'use client'

import Link from 'next/link'
import { useEffect, useId, useRef, useState } from 'react'
import { Say, type Said } from './controls'

export default function PasswordField({
  label, note, forgot = false, refusal = null, value, onChange, ...input
}: {
  label: string
  note?: string
  forgot?: boolean
  refusal?: Said | null
  value: string
  onChange: (value: string) => void
} & Omit<React.InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange'>) {
  const id = useId()
  const [shown, setShown] = useState(false)
  const ref = useRef<HTMLInputElement>(null)
  const invalid = refusal !== null
  useEffect(() => { if (invalid) ref.current?.focus() }, [invalid])
  return (
    <div className="set-field" data-forgot={forgot || undefined}>
      <label htmlFor={id}>{label}</label>
      <div className="set-password">
        <input
          {...input}
          id={id}
          type={shown ? 'text' : 'password'}
          required
          spellCheck={false}
          autoCapitalize="none"
          ref={ref}
          aria-invalid={invalid || undefined}
          aria-describedby={[note && `${id}note`, invalid && `${id}say`].filter(Boolean).join(' ') || undefined}
          value={value}
          onChange={(e) => onChange(e.target.value)}
        />
        <button type="button" aria-pressed={shown} aria-label={`Show ${label.toLowerCase()}`} onClick={() => setShown((s) => !s)}>
          {shown ? 'Hide' : 'Show'}
        </button>
      </div>
      {forgot && <Link href="/forgot-password" className="set-link">Forgot it?</Link>}
      {note && <p className="set-hint" id={`${id}note`}>{note}</p>}
      <Say said={refusal} id={`${id}say`} />
    </div>
  )
}
