'use server'

import { createHash } from 'node:crypto'
import { cookies, headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { leakedPassword, LEAKED_PASSWORD } from '@/lib/auth/leaked-password'
import { checkLimits, ipKey, RATE_LIMITS } from '@/lib/ratelimit'
import { MIN_PASSWORD, SHORT_PASSWORD } from '@/lib/settings/messages'
import { createClient } from '@/lib/supabase/server'
import { INVALID_LINK_PATH, RECOVERY_ACCOUNT_COOKIE, RECOVERY_REDIRECT_PATH, RESET_PATH } from '@/lib/auth/password-recovery'

export type RecoveryState = { error: string } | { sent: true } | null

export async function requestPasswordReset(_state: RecoveryState, form: FormData): Promise<RecoveryState> {
  const email = form.get('email')
  if (typeof email !== 'string' || !email.trim()) return { error: 'Enter your email address.' }

  try {
    const origin = (await headers()).get('origin')
    if (!origin) return { error: 'Reload the page and try again.' }
    const address = createHash('sha256').update(email.trim().toLowerCase()).digest('hex')
    const limited = await checkLimits([
      { rule: RATE_LIMITS.resetCaller, key: ipKey(await headers()) },
      { rule: RATE_LIMITS.resetEmail, key: `email:${address}` },
    ])
    if (!limited.allowed) return { error: 'Please wait a little before asking for another link.' }
    const captcha = form.get('captcha')
    const supabase = await createClient()
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: new URL(RECOVERY_REDIRECT_PATH, origin).href,
      ...(typeof captcha === 'string' && captcha ? { captchaToken: captcha } : {}),
    })
    if (error?.code === 'captcha_failed') return { error: 'We could not check that you are a person. Turn off any blocker for this page and try again.' }
    if (error?.status === 429) {
      console.error('[reset] Supabase refused a second link:', error.code)
      return { sent: true }
    }
    if (error && error.code !== 'user_not_found') return { error: 'The email could not be sent. Try again.' }
    return { sent: true }
  } catch {
    return { error: 'The email could not be sent. Try again.' }
  }
}

export async function setNewPassword(account: string, _state: RecoveryState, form: FormData): Promise<RecoveryState> {
  const store = await cookies()
  if (!account || store.get(RECOVERY_ACCOUNT_COOKIE)?.value !== account) redirect(INVALID_LINK_PATH)
  const password = form.get('password')
  if (typeof password !== 'string' || password.length < MIN_PASSWORD) return { error: SHORT_PASSWORD }
  if (await leakedPassword(password)) return { error: LEAKED_PASSWORD }

  const supabase = await createClient()
  const { data: { user }, error: readError } = await supabase.auth.getUser()
  if (readError && (!readError.status || readError.status >= 500)) {
    return { error: 'Your account could not be checked. Try again.' }
  }
  if (user?.id !== account) redirect(INVALID_LINK_PATH)

  try {
    const { error } = await supabase.auth.updateUser({ password })
    if (error?.code === 'same_password') return { error: 'Choose a different password from your old one.' }
    if (error?.code === 'weak_password') return { error: 'Choose a stronger password and try again.' }
    if (error) return { error: 'Your password could not be saved. Try again.' }
  } catch {
    return { error: 'Your password could not be saved. Try again.' }
  }

  store.set(RECOVERY_ACCOUNT_COOKIE, '', { path: RESET_PATH, maxAge: 0 })
  redirect(RESET_PATH + '?updated=1')
}
