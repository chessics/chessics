import type { createClient } from '@/lib/supabase/client'
import { leakedPassword } from './leaked-password'
import { alreadyRegistered, EMAIL_CONFIRM_REDIRECT_PATH, signUpOutcome } from './signup'

export type CreateAccount =
  | { kind: 'signed_in' }
  | { kind: 'confirm_email' }
  | { kind: 'refused'; why: 'taken' | 'bad_email' | 'too_many' | 'password' | 'leaked' | 'captcha' | 'unknown' }

export async function createAccount(supabase: ReturnType<typeof createClient>, email: string, password: string, captcha: () => Promise<string | undefined>): Promise<CreateAccount> {
  if (await leakedPassword(password)) return { kind: 'refused', why: 'leaked' }
  const captchaToken = await captcha()
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: { emailRedirectTo: window.location.origin + EMAIL_CONFIRM_REDIRECT_PATH, captchaToken },
  })
  if (error || alreadyRegistered(data.user)) {
    const message = error?.message.toLowerCase() ?? 'already registered'
    const why = message.includes('already registered') ? 'taken'
      : error?.code === 'captcha_failed' ? 'captcha'
      : error?.code === 'email_address_invalid' ? 'bad_email'
      : error?.status === 429 ? 'too_many'
      : message.includes('password') ? 'password'
      : 'unknown'
    return { kind: 'refused', why }
  }
  if (signUpOutcome(data.session) === 'confirm_email') return { kind: 'confirm_email' }
  return { kind: 'signed_in' }
}
