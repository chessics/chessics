import type { createClient } from '@/lib/supabase/client'
import { alreadyRegistered, EMAIL_CONFIRM_REDIRECT_PATH, signUpOutcome } from './signup'

export type CreateAccount =
  | { kind: 'signed_in' }
  | { kind: 'confirm_email' }
  | { kind: 'refused'; why: 'taken' | 'bad_email' | 'too_many' | 'password' | 'unknown' }

export async function createAccount(supabase: ReturnType<typeof createClient>, email: string, password: string): Promise<CreateAccount> {
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: { emailRedirectTo: window.location.origin + EMAIL_CONFIRM_REDIRECT_PATH },
  })
  if (error || alreadyRegistered(data.user)) {
    const message = error?.message.toLowerCase() ?? 'already registered'
    const why = message.includes('already registered') ? 'taken'
      : error?.code === 'email_address_invalid' ? 'bad_email'
      : error?.status === 429 ? 'too_many'
      : message.includes('password') ? 'password'
      : 'unknown'
    return { kind: 'refused', why }
  }
  if (signUpOutcome(data.session) === 'confirm_email') return { kind: 'confirm_email' }
  if (data.user) await supabase.from('profiles').insert({ id: data.user.id })
  return { kind: 'signed_in' }
}
