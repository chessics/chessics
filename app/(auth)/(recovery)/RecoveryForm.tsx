'use client'

import { startTransition, useActionState, useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { useFormStatus } from 'react-dom'
import PasswordField from '@/components/auth/PasswordField'
import { useCaptcha } from '@/components/auth/useCaptcha'
import { MIN_PASSWORD } from '@/lib/settings/messages'
import s from '@/components/auth/auth.module.css'
import { requestPasswordReset, setNewPassword, type RecoveryState } from './actions'

function Submit({ label, busy }: { label: string; busy: string }) {
  const { pending } = useFormStatus()
  return <button type="submit" disabled={pending} className={s.submit}>{pending ? busy : label}</button>
}

function useAnswer(state: RecoveryState, field: string) {
  const [dismissed, setDismissed] = useState<RecoveryState>(null)
  const title = useRef<HTMLHeadingElement>(null)
  const answer = state === dismissed ? null : state
  useEffect(() => {
    if (!state) return
    if (answer && 'sent' in answer) title.current?.focus()
    else if (answer || 'sent' in state) document.getElementById(field)?.focus()
  }, [state, answer, field])
  return { answer, title, dismiss: () => setDismissed(state) }
}

export function RequestLink({ invalidLink }: { invalidLink: boolean }) {
  const [state, action] = useActionState(requestPasswordReset, null)
  const { answer, title, dismiss } = useAnswer(state, 'auth-email')
  const [email, setEmail] = useState('')
  const captcha = useCaptcha()
  const send = captcha.slot === null ? action : async (form: FormData) => {
    form.set('captcha', (await captcha.token()) ?? '')
    startTransition(() => action(form))
  }

  if (answer && 'sent' in answer) return (
    <>
      <div role="status">
        <h1 ref={title} tabIndex={-1} className={`font-headline focus-landing ${s.title}`}>Check your email</h1>
        <p className={s.lead}>
          If an account uses {email.trim() ? <strong>{email.trim()}</strong> : 'that address'}, a reset link is on its way. Open it in this browser.
        </p>
      </div>
      <div className={s.foot}>
        <p>
          No email? Check your spam folder or{' '}
          <button type="button" className={s.textButton} onClick={dismiss}>try again</button>
        </p>
        <p><Link href="/login">Back to sign in</Link></p>
      </div>
    </>
  )

  return (
    <>
      <div>
        <h1 className={`font-headline ${s.title}`}>Reset your password</h1>
        {!(invalidLink && !state) && <p className={s.lead}>We’ll email you a link to set a new one.</p>}
      </div>
      <form action={send} onFocus={() => void captcha.preload()} className={s.form}>
        {invalidLink && !state && (
          <p role="alert" className={s.error}>This reset link is no longer usable. Request a new one and open it in this browser.</p>
        )}
        <div>
          <div className={s.labelRow}>
            <label htmlFor="auth-email">Email</label>
          </div>
          <input
            type="email"
            placeholder="you@example.com"
            autoComplete="email"
            id="auth-email"
            name="email"
            value={email}
            onChange={(e) => { setEmail(e.target.value); dismiss() }}
            required
            maxLength={254}
            className={s.input}
          />
        </div>
        {captcha.slot}
        {answer && 'error' in answer && <p role="alert" className={s.error}>{answer.error}</p>}
        <Submit label="Send reset link" busy="Sending…" />
      </form>
      <div className={s.foot}>
        <p>Remembered it? <Link href="/login">Sign in</Link></p>
      </div>
    </>
  )
}

export function NewPassword({ account }: { account: string }) {
  const [state, action] = useActionState(setNewPassword.bind(null, account), null)
  const { answer, dismiss } = useAnswer(state, 'auth-password')
  const [password, setPassword] = useState('')
  return (
    <>
      <h1 className={`font-headline ${s.title}`}>Set a new password</h1>
      <form action={action} className={s.form}>
        <PasswordField label="New password" value={password} onChange={(v) => { setPassword(v); dismiss() }} disabled={false} autoComplete="new-password" minLength={MIN_PASSWORD} hint={`At least ${MIN_PASSWORD} characters`} />
        {answer && 'error' in answer && <p role="alert" className={s.error}>{answer.error}</p>}
        <Submit label="Save password" busy="Saving…" />
      </form>
      <div className={s.foot}>
        <p>Keep the old one? <Link href="/workbench">Go to your report</Link></p>
      </div>
    </>
  )
}
