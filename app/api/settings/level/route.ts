import { NextResponse, type NextRequest } from 'next/server'
import { guard, readBody, refuse } from '@/lib/settings/guard'
import { RATE_LIMITS } from '@/lib/ratelimit'
import { createServiceClient } from '@/lib/supabase/service'

export async function POST(req: NextRequest) {
  const g = await guard(RATE_LIMITS.settingsSave)
  if (g.refused) return g.refused
  const level = (await readBody(req))?.level
  if (typeof level !== 'number' || !Number.isInteger(level) || level < 0 || level > 4) return refuse('invalid_level', 400)
  const { data, error } = await createServiceClient().from('profiles').update({ preferred_calibration_override: level }).eq('id', g.user.id).select('id')
  if (error || !data?.length) {
    console.error('[settings/level]', error?.message ?? 'no profile')
    return refuse('try_again', 503)
  }
  return NextResponse.json({ level })
}
