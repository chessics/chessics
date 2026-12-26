import { NextResponse, type NextRequest } from 'next/server'
import { guard, passwordRefusal, provePassword, readBody, refuse } from '@/lib/settings/guard'
import { RATE_LIMITS } from '@/lib/ratelimit'

export async function POST(req: NextRequest) {
  const g = await guard(RATE_LIMITS.accountSecurity)
  if (g.refused) return g.refused
  const body = await readBody(req)
  const email = typeof body?.email === 'string' ? body.email.trim() : ''
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return refuse('invalid_email', 400)
  if (email.toLowerCase() === g.user.email?.toLowerCase()) return refuse('same_email', 400)
  const proof = await provePassword(g.supabase, g.user, body?.password)
  if (proof !== 'ok') return passwordRefusal(proof)

  const { data, error } = await g.supabase.auth.updateUser(
    { email },
    { emailRedirectTo: new URL('/api/auth/callback?next=/settings/account', req.nextUrl.origin).href }
  )
  if (error) {
    if (error.code === 'email_exists') return refuse('email_taken', 409)
    if (error.code === 'email_address_invalid' || error.code === 'validation_failed') return refuse('invalid_email', 400)
    console.error('[settings/email]', error.message)
    return refuse('try_again', 503)
  }
  const changed = data.user?.email?.toLowerCase() === email.toLowerCase()
  return NextResponse.json({ email: data.user?.email ?? null, pendingEmail: changed ? null : email })
}
