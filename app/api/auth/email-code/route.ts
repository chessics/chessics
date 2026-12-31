import { NextResponse, type NextRequest } from 'next/server'
import { Redis } from '@upstash/redis'
import { CODE_LENGTH, emailConfirmed } from '@/lib/auth/confirm-rule'
import { checkCode, makeCode, sendCodeEmail, type CodeStore } from '@/lib/auth/email-code'
import { checkLimits, RATE_LIMITS, SITE_KEY, tooManyRequests, userKey } from '@/lib/ratelimit'
import { guard, readBody, refuse } from '@/lib/settings/guard'
import { createServiceClient } from '@/lib/supabase/service'

export const dynamic = 'force-dynamic'

const store = (): CodeStore =>
  new Redis({ url: process.env.UPSTASH_REDIS_REST_URL!, token: process.env.UPSTASH_REDIS_REST_TOKEN!, automaticDeserialization: false })

export async function POST() {
  const g = await guard(null)
  if (g.refused) return g.refused
  const { id, email } = g.user
  if (!email) return refuse('no_email', 400)
  if (emailConfirmed(g.user)) return NextResponse.json({ confirmed: true })
  const key = userKey(id)
  const limited = await checkLimits([
    { rule: RATE_LIMITS.emailCode, key },
    { rule: RATE_LIMITS.emailCodeDay, key },
    { rule: RATE_LIMITS.emailCodesAll, key: SITE_KEY },
  ])
  if (!limited.allowed) return tooManyRequests(limited)
  try {
    if (await sendCodeEmail(await makeCode(store(), id, email), email)) return NextResponse.json({ sent: true })
  } catch (err) {
    console.error('[email-code] could not keep a code:', err instanceof Error ? err.message : err)
  }
  return refuse('not_sent', 503)
}

export async function PUT(req: NextRequest) {
  const g = await guard(RATE_LIMITS.emailCodeTry)
  if (g.refused) return g.refused
  const { id, email } = g.user
  if (!email) return refuse('no_email', 400)
  if (emailConfirmed(g.user)) return NextResponse.json({ confirmed: true })
  const code = (await readBody(req))?.code
  if (typeof code !== 'string' || !new RegExp(`^\\d{${CODE_LENGTH}}$`).test(code)) return refuse('wrong_code', 400)
  try {
    const answer = await checkCode(store(), id, email, code)
    if (answer !== 'ok') return refuse(answer === 'wrong' ? 'wrong_code' : 'code_gone', answer === 'wrong' ? 400 : 410)
    const { error } = await createServiceClient().auth.admin.updateUserById(id, { app_metadata: { confirmed_email: email.toLowerCase() } })
    if (error) throw error
    return NextResponse.json({ confirmed: true })
  } catch (err) {
    console.error('[email-code] could not confirm:', err instanceof Error ? err.message : err)
    return refuse('try_again', 503)
  }
}
