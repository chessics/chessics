import { NextResponse, type NextRequest } from 'next/server'
import { guard, readBody, refuse } from '@/lib/settings/guard'
import { cleanStored } from '@/lib/settings/prefs'
import { RATE_LIMITS } from '@/lib/ratelimit'

export async function PUT(req: NextRequest) {
  const g = await guard(RATE_LIMITS.settingsSave)
  if (g.refused) return g.refused
  const sent = cleanStored(await readBody(req))
  if (!sent || sent.at === 0) return refuse('invalid_prefs', 400)
  const prefs = { ...sent, at: Math.min(sent.at, Date.now() + 60_000) }
  const { error } = await g.supabase.auth.updateUser({ data: { prefs } })
  if (error) {
    console.error('[settings/prefs]', error.message)
    return refuse('try_again', 503)
  }
  return NextResponse.json({ ok: true })
}
