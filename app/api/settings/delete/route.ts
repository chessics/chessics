import { NextResponse, type NextRequest } from 'next/server'
import { guard, passwordRefusal, provePassword, readBody, refuse } from '@/lib/settings/guard'
import { deleteAccount } from '@/lib/settings/account'
import { ACTIVE_ACCOUNT_COOKIE } from '@/lib/accounts/rules'
import { RATE_LIMITS } from '@/lib/ratelimit'
import { createServiceClient } from '@/lib/supabase/service'

export const maxDuration = 60
const BUDGET_MS = 45_000

export async function POST(req: NextRequest) {
  const deadline = Date.now() + BUDGET_MS
  const g = await guard(RATE_LIMITS.accountSecurity)
  if (g.refused) return g.refused
  const body = await readBody(req)
  let admin
  try {
    admin = createServiceClient()
  } catch (err) {
    console.error('[settings/delete]', err)
    return refuse('try_again', 503)
  }
  const proof = await provePassword(g.supabase, g.user, body?.password)
  if (proof !== 'ok') return passwordRefusal(proof)

  const outcome = await deleteAccount(admin, g.user.id, deadline)
  if (outcome !== 'deleted') return refuse(outcome === 'unfinished' ? 'unfinished' : 'try_again', 503)
  await g.supabase.auth.signOut({ scope: 'local' }).catch(() => undefined)
  const res = NextResponse.json({ ok: true })
  res.cookies.set(ACTIVE_ACCOUNT_COOKIE, '', { path: '/', maxAge: 0 })
  return res
}
