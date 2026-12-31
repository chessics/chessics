'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { loadClient, preloadClient } from '@/lib/supabase/lazy-client'
import { googleSignInEnabled } from '@/lib/auth/google'
import { loginReviewPath } from '@/lib/auth/next-path'
import { takeEmail } from '@/lib/auth/carry-email'
import { transferGuestSession } from '@/lib/auth/transfer'
import { takeWanted } from '@/lib/auth/wanted'
import AuthShell from '@/components/auth/AuthShell'
import PasswordField from '@/components/auth/PasswordField'
import { CAPTCHA_FAILED, useCaptcha } from '@/components/auth/useCaptcha'
import { TOO_MANY, useAuthError } from '@/components/auth/useAuthError'
import s from '@/components/auth/auth.module.css'

export default function LoginPage() {
  const router = useRouter()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useAuthError(loading)
  const captcha = useCaptcha()

  useEffect(() => { const carried = takeEmail(); if (carried) setEmail(carried) }, [])

  async function authClient() {
    const client = await loadClient()
    if (!client) {
      setError({ text: 'The page did not finish loading. Check your connection and try again.' })
      setLoading(false)
    }
    return client
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    setLoading(true)

    const supabase = await authClient()
    if (!supabase) return
    const { error: authError } = await supabase.auth.signInWithPassword({ email, password, options: { captchaToken: await captcha.token() } })

    if (authError) {
      if (authError.message.toLowerCase().includes('invalid login credentials')) {
        setError({ field: 'password', text: 'Incorrect email or password. Please try again.' })
      } else if (authError.message.toLowerCase().includes('email not confirmed')) {
        setError({ field: 'email', text: 'Please confirm your email address before signing in.' })
      } else if (authError.code === 'captcha_failed') {
        setError({ text: CAPTCHA_FAILED })
      } else if (authError.status === 429) {
        setError({ text: TOO_MANY })
      } else {
        setError({ text: 'You are not signed in. Check your connection and try again.' })
      }
      setLoading(false)
      return
    }

    await transferGuestSession()

    const next = new URLSearchParams(window.location.search).get('next')
    const wanted = takeWanted()
    if (wanted && !next) router.push(wanted)
    else router.push(loginReviewPath(next))
    router.refresh()
  }

  return (
    <AuthShell scene="quiet" story="Your move.">
      <div>
        <h1 className={`font-headline ${s.title}`}>Sign in</h1>
        <p className={s.lead}>
          Your reports and training are here.<br />
          New here?{' '}
          <Link href="/signup" className={s.link}>Create an account</Link>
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
        <PasswordField value={password} onChange={(v) => { setPassword(v); setError(null) }} disabled={loading} autoComplete="current-password" invalid={error?.field === 'password'} />
        <Link href="/forgot-password" className={s.link}>
          Forgot password?
        </Link>

        {captcha.slot}
        {error && <p role="alert" id="auth-error" className={s.error}>{error.text}</p>}

        <button type="submit" disabled={loading} className={s.submit}>
          {loading ? 'Signing in…' : 'Sign in'}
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
                const callback = new URL('/api/auth/callback', window.location.origin)
                const next = new URLSearchParams(window.location.search).get('next')
                if (next) callback.searchParams.set('next', loginReviewPath(next))
                await supabase.auth.signInWithOAuth({
                  provider: 'google',
                  options: { redirectTo: callback.toString() },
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

      <p className={s.foot} style={{ display: 'block' }}>
        Just want a look first?{' '}
        <Link href="/">Analyze 10 games without an account</Link>
      </p>
    </AuthShell>
  )
}
