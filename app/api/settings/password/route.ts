import { leakedPassword } from '@/lib/auth/leaked-password'
import { NextResponse, type NextRequest } from 'next/server'
import { guard, passwordRefusal, provePassword, readBody, refuse } from '@/lib/settings/guard'
import { MIN_PASSWORD } from '@/lib/settings/messages'
import { RATE_LIMITS } from '@/lib/ratelimit'

export async function POST(req: NextRequest) {
  const g = await guard(RATE_LIMITS.accountSecurity)
  if (g.refused) return g.refused
  const body = await readBody(req)
  const next = body?.next
  if (typeof next !== 'string' || next.length < MIN_PASSWORD) return refuse('short_password', 400)
  const proof = await provePassword(g.supabase, g.user, body?.current)
  if (proof !== 'ok') return passwordRefusal(proof)
  if (next === body?.current) return refuse('same_password', 400)
  if (await leakedPassword(next)) return refuse('leaked_password', 400)

  const { error } = await g.supabase.auth.updateUser({ password: next, current_password: body?.current as string })
  if (error) {
    if (error.code === 'same_password') return refuse('same_password', 400)
    if (error.code === 'weak_password') return refuse('weak_password', 400)
    console.error('[settings/password]', error.message)
    return refuse('try_again', 503)
  }
  const { error: others } = await g.supabase.auth.signOut({ scope: 'others' })
  if (others) console.error('[settings/password] other devices:', others.message)
  return NextResponse.json({ ok: true, othersSignedOut: !others })
}
