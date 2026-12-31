'use client'

import Link from 'next/link'
import { useCallback, useEffect, useRef, useState } from 'react'
import { CODE_LENGTH } from '@/lib/auth/confirm-rule'
import './confirm-email.css'

const RESEND_S = 45
const LIT_MS = 620

const PROBLEMS: Record<string, string> = {
  wrong_code: 'That code isn’t right. Check the newest email from Chessics.',
  code_gone: 'That code no longer works. Send a new one.',
  not_sent: 'The email didn’t go. Try again.',
  full: 'No more codes can be sent today. Try again tomorrow.',
}
const FAILED = 'Couldn’t reach Chessics. Try again.'

export type ConfirmReason = 'size' | 'day'

export default function ConfirmEmail({ email, reason, games, sendNow, smaller, onSmaller, onConfirmed }: {
  email: string
  reason: ConfirmReason
  games: number
  sendNow: boolean
  smaller: number
  onSmaller: () => void
  onConfirmed: () => void
}) {
  const [asked, setAsked] = useState(sendNow)
  const [sending, setSending] = useState(false)
  const [code, setCode] = useState('')
  const [state, setState] = useState<'typing' | 'checking' | 'right'>('typing')
  const [problem, setProblem] = useState<string | null>(null)
  const [misses, setMisses] = useState(0)
  const [wait, setWait] = useState(0)
  const [focused, setFocused] = useState(false)
  const field = useRef<HTMLInputElement>(null)
  const done = useRef(onConfirmed)
  useEffect(() => { done.current = onConfirmed })

  const right = useCallback(() => {
    setProblem(null)
    setState('right')
    setTimeout(() => done.current(), LIT_MS)
  }, [])

  const send = useCallback(async () => {
    setAsked(true)
    setSending(true)
    setProblem(null)
    setCode('')
    try {
      const res = await fetch('/api/auth/email-code', { method: 'POST' })
      const data = (await res.json().catch(() => null)) as { confirmed?: boolean } | null
      if (data?.confirmed) return right()
      const after = Number(res.headers.get('Retry-After'))
      if (res.ok) setWait(RESEND_S)
      else if (res.status === 429 && after > 0 && after <= RESEND_S) setWait(after)
      else setProblem(res.status === 429 ? PROBLEMS.full : PROBLEMS.not_sent)
    } catch {
      setProblem(FAILED)
    } finally {
      setSending(false)
      field.current?.focus({ preventScroll: true })
    }
  }, [right])

  const sent = useRef(false)
  useEffect(() => {
    if (!sendNow || sent.current) return
    sent.current = true
    void send()
  }, [sendNow, send])
  useEffect(() => { if (asked) field.current?.focus({ preventScroll: true }) }, [asked])
  const counting = wait > 0
  const box = useRef<HTMLElement>(null)
  useEffect(() => { box.current?.scrollIntoView({ block: 'nearest' }) }, [asked, counting, problem])
  useEffect(() => {
    if (!counting) return
    const t = setInterval(() => setWait((n) => Math.max(0, n - 1)), 1000)
    return () => clearInterval(t)
  }, [counting])

  async function check(full: string) {
    setState('checking')
    setProblem(null)
    try {
      const res = await fetch('/api/auth/email-code', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: full }),
      })
      if (res.ok) return right()
      const data = (await res.json().catch(() => null)) as { error?: string } | null
      setProblem(res.status === 429 ? 'Too many tries. Wait ten minutes, then send a new code.' : PROBLEMS[data?.error ?? ''] ?? FAILED)
      setMisses((n) => n + 1)
      setCode('')
    } catch {
      setProblem(FAILED)
    }
    setState('typing')
    field.current?.focus()
  }

  function type(value: string) {
    if (state !== 'typing') return
    const digits = value.replace(/\D/g, '').slice(0, CODE_LENGTH)
    setCode(digits)
    if (digits) setProblem(null)
    if (digits.length === CODE_LENGTH && digits !== code) void check(digits)
  }

  if (!asked) return (
    <section ref={box} className="confirm" aria-labelledby="confirm-title">
      <h2 id="confirm-title">Confirm your email to go on</h2>
      <p>
        {reason === 'size' ? 'Reports of 50 games or more need a confirmed email.' : 'Without a confirmed email you can analyze 50 games a day.'}
        {' '}We’ll send a code to <strong>{email}</strong>.
      </p>
      <button type="button" className="editorial-action" onClick={() => void send()}>Email me a code</button>
      {reason === 'size' && <p className="confirm-ways"><button type="button" onClick={onSmaller}>Analyze {smaller} games instead</button></p>}
    </section>
  )

  return (
    <section ref={box} className="confirm" aria-labelledby="confirm-title">
      <h2 id="confirm-title">{state === 'right' ? 'Email confirmed' : 'Enter the code we emailed you'}</h2>
      <p id="confirm-where">
        {state === 'right' ? <>Starting your {games === 1 ? 'game' : `${games} games`}.</> : <>{sending ? 'Sending to' : 'Sent to'} <strong>{email}</strong>. Your {games === 1 ? 'game starts' : `${games} games start`} when you enter it.</>}
      </p>
      <div className="confirm-rank" data-state={state} data-focused={focused || undefined} data-missed={misses ? (misses % 2 ? 'odd' : 'even') : undefined}>
        <input
          ref={field}
          value={code}
          onChange={(e) => type(e.target.value)}
          onFocus={(e) => { setFocused(true); e.target.setSelectionRange(code.length, code.length) }}
          onBlur={() => setFocused(false)}
          readOnly={state !== 'typing'}
          inputMode="numeric"
          autoComplete="one-time-code"
          aria-label="Six-digit code"
          aria-describedby={problem ? 'confirm-problem' : 'confirm-where'}
          aria-invalid={problem ? true : undefined}
          enterKeyHint="done"
          spellCheck={false}
        />
        {Array.from({ length: CODE_LENGTH }, (_, i) => (
          <span key={i} aria-hidden="true" data-next={i === code.length || undefined} style={{ '--i': i } as React.CSSProperties}>
            {code[i] ?? ''}
          </span>
        ))}
      </div>
      <p className="sr-only" role="status">{state === 'right' ? 'Email confirmed. Starting your report.' : ''}</p>
      {problem && <p role="alert" id="confirm-problem" className="analyze-problem">{problem}</p>}
      {state !== 'right' && (
        <p className="confirm-ways">
          <button type="button" onClick={() => void send()} disabled={wait > 0 || sending || state === 'checking'}>
            {wait > 0 ? <>Send a new code in <span>0:{String(wait).padStart(2, '0')}</span></> : 'Send a new code'}
          </button>
          <Link href="/settings/account">Change your email</Link>
          {reason === 'size' && <button type="button" onClick={onSmaller}>Analyze {smaller} games instead</button>}
        </p>
      )}
    </section>
  )
}
