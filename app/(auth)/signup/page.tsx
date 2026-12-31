'use client'

import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { loadClient, preloadClient } from '@/lib/supabase/lazy-client'
import { googleSignInEnabled } from '@/lib/auth/google'
import { createAccount } from '@/lib/auth/create-account'
import { EMAIL_CONFIRM_REDIRECT_PATH } from '@/lib/auth/signup'
import { takeWanted } from '@/lib/auth/wanted'
import { GUEST_SESSION_KEY, transferableGuestToken, transferGuestSession } from '@/lib/auth/transfer'
import { GUEST_WAIT_SCRIPT, guestReport, markGuestWait } from '@/lib/auth/guest-report'
import SignInFooter from '@/components/auth/SignInFooter'
import { FILM_WAIT_SCRIPT } from '@/components/auth/film-wait'
import AuthShell from '@/components/auth/AuthShell'
import PasswordField from '@/components/auth/PasswordField'
import { CAPTCHA_FAILED, useCaptcha } from '@/components/auth/useCaptcha'
import { LEAKED_PASSWORD } from '@/lib/auth/leaked-password'
import { MIN_PASSWORD, SHORT_PASSWORD } from '@/lib/settings/messages'
import { TOO_MANY, useAuthError } from '@/components/auth/useAuthError'
import s from '@/components/auth/auth.module.css'

const useBeforePaint = typeof window === 'undefined' ? useEffect : useLayoutEffect
const REPORT_WAIT_MS = 800

export default function SignupPage() {
  const router = useRouter()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useAuthError(loading)
  const captcha = useCaptcha()
  const [confirmFor, setConfirmFor] = useState<string | null>(null)
  const [guestInBrowser, setGuestInBrowser] = useState(false)
  const [report, setReport] = useState<{ found: string | null } | null>(null)
  useBeforePaint(() => {
    let off = false
    let timer = 0
    try {
      const raw = localStorage.getItem(GUEST_SESSION_KEY)
      const token = raw ? transferableGuestToken(JSON.parse(raw)) : null
      setGuestInBrowser(Boolean(token))
      if (token) {
        markGuestWait(true)
        const settle = (r: { found: string | null } | null) => {
          if (off) return
          off = true
          setReport(r)
          markGuestWait(false)
        }
        timer = window.setTimeout(() => settle(null), REPORT_WAIT_MS)
        void guestReport(token).then((r) => settle(r.ready ? { found: r.found } : null))
      } else markGuestWait(false)
    } catch {
      setGuestInBrowser(false)
      markGuestWait(false)
    }
    return () => { off = true; window.clearTimeout(timer); markGuestWait(false) }
  }, [])

  const confirmTitle = useRef<HTMLHeadingElement>(null)
  const [changing, setChanging] = useState(false)
  useEffect(() => {
    if (confirmFor) confirmTitle.current?.focus()
    else if (changing) document.getElementById('auth-email')?.focus()
  }, [confirmFor, changing])

  async function authClient() {
    const client = await loadClient()
    if (!client) {
      setError({ text: 'The page did not finish loading. Check your connection and try again.' })
      setLoading(false)
    }
    return client
  }

  const [resent, setResent] = useState<'sending' | 'sent' | 'failed' | null>(null)
  const sendAgain = async () => {
    if (!confirmFor || resent === 'sending') return
    setResent('sending')
    const client = await loadClient()
    const { error: failed } = client
      ? await client.auth.resend({ type: 'signup', email: confirmFor, options: { emailRedirectTo: window.location.origin + EMAIL_CONFIRM_REDIRECT_PATH, captchaToken: await captcha.token() } })
      : { error: true }
    setResent(failed ? 'failed' : 'sent')
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    setLoading(true)

    const supabase = await authClient()
    if (!supabase) return
    const answer = await createAccount(supabase, email, password, captcha.token)

    if (answer.kind === 'refused') {
      setError({
        taken: { field: 'email' as const, text: <>An account with this email already exists. <Link href="/login">Sign in instead</Link></> },
        bad_email: { field: 'email' as const, text: 'This email address was not accepted. Check it for typos or use another one.' },
        too_many: { text: TOO_MANY },
        password: { field: 'password' as const, text: SHORT_PASSWORD },
        leaked: { field: 'password' as const, text: LEAKED_PASSWORD },
        captcha: { text: CAPTCHA_FAILED },
        unknown: { text: 'The account was not created. Check your connection and try again.' },
      }[answer.why])
      setLoading(false)
      return
    }

    if (answer.kind === 'confirm_email') {
      setChanging(false)
      setConfirmFor(email)
      setLoading(false)
      return
    }

    await transferGuestSession()

    router.push(takeWanted() ?? '/workbench')
    router.refresh()
  }

  return (
    <>
    <script dangerouslySetInnerHTML={{ __html: GUEST_WAIT_SCRIPT + FILM_WAIT_SCRIPT }} />
    <AuthShell
      scene="mate"
      story={report?.found ?? <><span>6.h3 looked harmless.</span> <span>Two moves later it was mate.</span></>}
    >
      {confirmFor ? (
        <>
          <div role="status">
            <h1 ref={confirmTitle} tabIndex={-1} className={`font-headline focus-landing ${s.title}`}>Check your email</h1>
            <p className={s.lead}>
              We sent a link to <strong>{confirmFor}</strong>. Open it to finish creating your account.
            </p>
            {guestInBrowser && (
              <p className={s.lead}>
                If you open the link elsewhere, sign in on this browser afterwards to keep your guest report.
              </p>
            )}
          </div>
          <div className={s.foot}>
            <p>
              No email? Check your spam folder.{' '}
              <button type="button" className={s.textButton} onClick={sendAgain}>Send it again</button>
            </p>
            <p role="status" className={s.note}>
              {resent === 'sending' ? 'Sending…' : resent === 'sent' ? 'Sent again.' : resent === 'failed' ? 'It was not sent. Wait a minute and try again.' : ''}
            </p>
            <p>
              Already confirmed?{' '}
              <Link href="/login">Sign in</Link>
            </p>
            <button type="button" className={s.textButton} onClick={() => { setConfirmFor(null); setResent(null); setChanging(true) }}>Use a different email</button>
          </div>
        </>
      ) : (
        <>
          <div className={s.intro}>
            <h1 className={`font-headline ${s.title}`}>{report ? 'Keep your report' : 'Create your account'}</h1>
            <p className={s.lead}>
              {report
                ? 'Guest reports are deleted after 7 days. With an account you keep yours and train on positions from your games.'
                : 'Chessics finds the move where a loss began in your Chess.com or Lichess games, then has you find a better one.'}
            </p>
          </div>
          <form onFocus={() => { preloadClient(); void captcha.preload() }} onSubmit={handleSubmit} className={s.form}>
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
                onChange={(e) => { setEmail(e.target.value); setError(null) }}
                required
                maxLength={254}
                disabled={loading}
                aria-invalid={error?.field === 'email' || undefined}
                aria-describedby={error?.field === 'email' ? 'auth-error' : undefined}
                className={s.input}
              />
            </div>
            <PasswordField value={password} onChange={(v) => { setPassword(v); setError(null) }} disabled={loading} autoComplete="new-password" minLength={MIN_PASSWORD} hint={`At least ${MIN_PASSWORD} characters`} invalid={error?.field === 'password'} />

            {error && <p role="alert" id="auth-error" className={s.error}>{error.text}</p>}

            <button type="submit" disabled={loading} className={s.submit}>
              {loading ? 'Creating account…' : 'Create account'}
            </button>
          </form>

          {googleSignInEnabled() && (
            <>
              <p className={s.or}>or</p>
              <button
              type="button"
              onClick={async () => {
                const supabase = await authClient()
                if (!supabase) return
                await supabase.auth.signInWithOAuth({
                  provider: 'google',
                  options: {
                    redirectTo: window.location.origin + '/api/auth/callback?next=/auth/complete',
                  },
                })
              }}
              className={s.google}
            >
              <svg width="18" height="18" viewBox="0 0 18 18" fill="none" xmlns="http://www.w3.org/2000/svg">
                <path d="M17.64 9.2c0-.637-.057-1.251-.164-1.84H9v3.481h4.844a4.14 4.14 0 0 1-1.796 2.716v2.259h2.908c1.702-1.567 2.684-3.875 2.684-6.615z" fill="#4285F4"/>
                <path d="M9 18c2.43 0 4.467-.806 5.956-2.18l-2.908-2.259c-.806.54-1.837.86-3.048.86-2.344 0-4.328-1.584-5.036-3.711H.957v2.332A8.997 8.997 0 0 0 9 18z" fill="#34A853"/>
                <path d="M3.964 10.71A5.41 5.41 0 0 1 3.682 9c0-.593.102-1.17.282-1.71V4.958H.957A8.996 8.996 0 0 0 0 9c0 1.452.348 2.827.957 4.042l3.007-2.332z" fill="#FBBC05"/>
                <path d="M9 3.58c1.321 0 2.508.454 3.44 1.345l2.582-2.58C13.463.891 11.426 0 9 0A8.997 8.997 0 0 0 .957 4.958L3.964 7.29C4.672 5.163 6.656 3.58 9 3.58z" fill="#EA4335"/>
              </svg>
              Continue with Google
            </button>
            </>
          )}
        </>
      )}

      {captcha.slot}

      {!confirmFor && (
        <div className={s.foot}>
          <SignInFooter confirming={confirmFor !== null} guestInBrowser={guestInBrowser} />
          <p>
            What Chessics keeps, and why: <Link href="/privacy">privacy policy</Link>
          </p>
        </div>
      )}
    </AuthShell>
    </>
  )
}
