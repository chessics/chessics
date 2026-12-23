'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { loadClient, preloadClient } from '@/lib/supabase/lazy-client'
import { googleSignInEnabled } from '@/lib/auth/google'
import { loginReviewPath } from '@/lib/auth/next-path'
import { transferGuestSession } from '@/lib/auth/transfer'

export default function LoginPage() {
  const router = useRouter()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

  async function authClient() {
    const client = await loadClient()
    if (!client) {
      setError('Could not load sign-in. Please try again.')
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
    const { error: authError } = await supabase.auth.signInWithPassword({ email, password })

    if (authError) {
      if (authError.message.toLowerCase().includes('invalid login credentials')) {
        setError('Incorrect email or password. Please try again.')
      } else if (authError.message.toLowerCase().includes('email not confirmed')) {
        setError('Please confirm your email address before signing in.')
      } else {
        setError('Something went wrong. Please try again.')
      }
      setLoading(false)
      return
    }

    await transferGuestSession()

    const next = new URLSearchParams(window.location.search).get('next')
    router.push(loginReviewPath(next))
    router.refresh()
  }

  return (
    <main className="min-h-screen flex items-center justify-center px-4" style={{ background: 'var(--bg)' }}>
      <div className="w-full max-w-sm flex flex-col gap-6">
        <div>
          <Link href="/" className="font-logo" style={{ fontSize: 28, color: 'var(--text)' }}>
            chess<span style={{ color: 'var(--gold)' }}>ics</span>
          </Link>
          <h1 className="mt-4 font-headline text-2xl font-medium" style={{ color: 'var(--text)' }}>Sign in</h1>
          <p className="mt-2 text-sm" style={{ color: 'var(--text-muted)' }}>
            Your reports, your training and more of your games. New here?{' '}
            <Link href="/signup" style={{ color: 'var(--text)', textDecoration: 'underline', textUnderlineOffset: 3 }}>
              Create an account
            </Link>
          </p>
        </div>

        <form onFocus={preloadClient} onSubmit={handleSubmit} className="flex flex-col gap-4">
          <label className="flex flex-col gap-1.5 text-sm" style={{ color: 'var(--text-muted)' }}>
            Email
          <input
            type="email"
            placeholder="you@example.com"
            aria-label="Email"
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            disabled={loading}
            className="w-full px-4 py-3 text-sm outline-none"
            style={{ background: 'var(--surface)', border: '1px solid var(--border-strong)', color: 'var(--text)' }}
          />
          </label>
          <label className="flex flex-col gap-1.5 text-sm" style={{ color: 'var(--text-muted)' }}>
            Password
          <input
            type="password"
            aria-label="Password"
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            disabled={loading}
            className="w-full px-4 py-3 text-sm outline-none"
            style={{ background: 'var(--surface)', border: '1px solid var(--border-strong)', color: 'var(--text)' }}
          />
          </label>
          <Link href="/forgot-password" className="self-start text-sm text-gold underline">
            Forgot password?
          </Link>

          {error && (
            <p role="alert" className="text-xs px-1" style={{ color: 'var(--text)', borderLeft: '1px solid var(--oxblood)', paddingLeft: 8 }}>
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full py-3 text-sm font-medium transition-opacity"
            style={{
              background: 'var(--gold)',
              color: 'var(--on-accent)',
              opacity: loading ? 0.6 : 1,
              cursor: loading ? 'not-allowed' : 'pointer',
            }}
          >
            {loading ? 'Signing in…' : 'Sign in'}
          </button>
        </form>

        {googleSignInEnabled() && (
          <>
            <div className="flex items-center gap-3">
              <div className="flex-1 h-px" style={{ background: 'var(--border)' }} />
              <span className="text-xs" style={{ color: 'var(--text-dim)' }}>or</span>
              <div className="flex-1 h-px" style={{ background: 'var(--border)' }} />
            </div>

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
              className="w-full py-3 text-sm font-medium flex items-center justify-center gap-3 transition-opacity hover:opacity-80"
              style={{
                background: 'var(--surface-2)',
                border: '1px solid var(--border-strong)',
                color: 'var(--text)',
                cursor: 'pointer',
              }}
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

        <p className="text-xs" style={{ color: 'var(--text-dim)' }}>
          Just want a look first?{' '}
          <Link href="/" style={{ color: 'var(--text-muted)', textDecoration: 'underline' }}>
            Analyze 10 games without an account
          </Link>
        </p>
      </div>
    </main>
  )
}
