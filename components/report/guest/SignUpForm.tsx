'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import { CAPTCHA_FAILED, useCaptcha } from '@/components/auth/useCaptcha'
import { TOO_MANY } from '@/components/auth/useAuthError'
import { carryEmail } from '@/lib/auth/carry-email'
import { createAccount } from '@/lib/auth/create-account'
import { LEAKED_PASSWORD } from '@/lib/auth/leaked-password'
import { transferGuestSession } from '@/lib/auth/transfer'
import { takeWanted, want, type Wish } from '@/lib/auth/wanted'
import { MIN_PASSWORD, SHORT_PASSWORD } from '@/lib/settings/messages'
import { loadClient, preloadClient } from '@/lib/supabase/lazy-client'

type Failed = { text: string; field?: 'email' | 'password' }

const WHY: Record<'taken' | 'bad_email' | 'too_many' | 'password' | 'leaked' | 'captcha' | 'unknown', Failed> = {
  taken: { field: 'email', text: 'An account with this email already exists.' },
  bad_email: { field: 'email', text: 'This email address was not accepted. Check it for typos or use another one.' },
  too_many: { text: TOO_MANY },
  password: { field: 'password', text: SHORT_PASSWORD },
  leaked: { field: 'password', text: LEAKED_PASSWORD },
  captcha: { text: CAPTCHA_FAILED },
  unknown: { text: 'The account was not created. Check your connection and try again.' },
}

export default function SignUpForm({ wish }: {
  wish: Wish
}) {
  const id = useId()
  const router = useRouter()
  const form = useRef<HTMLFormElement>(null)
  const sent = useRef<HTMLParagraphElement>(null)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [shown, setShown] = useState(false)
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState<Failed | null>(null)
  const [confirm, setConfirm] = useState(false)
  const captcha = useCaptcha()

  useEffect(() => {
    if (failed && !busy) form.current?.querySelector<HTMLElement>(failed.field ? `[name=${failed.field}]` : '[type=submit]')?.focus()
  }, [failed, busy])
  useEffect(() => { if (confirm) sent.current?.focus() }, [confirm])

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setFailed(null)
    setBusy(true)
    want(wish)
    const supabase = await loadClient()
    const answer = supabase ? await createAccount(supabase, email, password, captcha.token).catch(() => null) : null
    if (!answer || answer.kind === 'refused') {
      setFailed(WHY[answer?.why ?? 'unknown'])
      return setBusy(false)
    }
    if (answer.kind === 'confirm_email') {
      setConfirm(true)
      return setBusy(false)
    }
    await transferGuestSession()
    router.push(takeWanted() ?? '/workbench')
    router.refresh()
  }

  const signIn = (said: string) => <Link href="/login" onClick={() => { want(wish); carryEmail(email) }}>{said}</Link>

  if (confirm) return (
    <div className="join-form" role="status">
      <p ref={sent} tabIndex={-1} className="join-sent">We sent a link to <b>{email}</b>. Open it to finish creating your account.</p>
      <p className="join-small">If you open the link elsewhere, sign in on this browser afterwards to keep your guest report.</p>
      <button type="button" className="sheet-link" onClick={() => setConfirm(false)}>Use a different email</button>
    </div>
  )

  return (
    <form ref={form} className="join-form" onFocus={() => { preloadClient(); void captcha.preload() }} onSubmit={submit}>
      <div className="join-field">
        <label htmlFor={`${id}e`}>Email</label>
        <input id={`${id}e`} name="email" type="email" autoComplete="email" placeholder="you@example.com" required maxLength={254} disabled={busy} value={email} onChange={(e) => { setEmail(e.target.value); setFailed(null) }} aria-invalid={failed?.field === 'email' || undefined} aria-describedby={failed ? `${id}x` : undefined} />
      </div>
      <div className="join-field">
        <label htmlFor={`${id}p`}>Password</label>
        <input id={`${id}p`} name="password" type={shown ? 'text' : 'password'} autoComplete="new-password" autoCapitalize="none" spellCheck={false} placeholder={`At least ${MIN_PASSWORD} characters`} required minLength={MIN_PASSWORD} disabled={busy} value={password} onChange={(e) => { setPassword(e.target.value); setFailed(null) }} aria-invalid={failed?.field === 'password' || undefined} aria-describedby={failed ? `${id}x` : undefined} />
        <button type="button" className="join-show" onClick={() => setShown((v) => !v)} aria-label={shown ? 'Hide password' : 'Show password'}>{shown ? 'Hide' : 'Show'}</button>
      </div>
      {captcha.slot}
      {failed && <p role="alert" id={`${id}x`} className="join-failed">{failed.text}{failed === WHY.taken && <> {signIn('Sign in instead')}</>}</p>}
      <button type="submit" className="editorial-action" disabled={busy}>{busy ? 'Creating account…' : 'Sign up free'}</button>
      {!failed && <p className="join-small"><span>Already have an account? {signIn('Sign in')}</span> <Link href="/privacy">Privacy policy</Link></p>}
    </form>
  )
}
