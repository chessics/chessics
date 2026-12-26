import { NextResponse } from 'next/server'
import { guard, refuse } from '@/lib/settings/guard'
import { RATE_LIMITS } from '@/lib/ratelimit'

export async function POST() {
  const g = await guard(RATE_LIMITS.settingsSave)
  if (g.refused) return g.refused
  const { error } = await g.supabase.auth.signOut({ scope: 'others' })
  if (error) {
    console.error('[settings/devices]', error.message)
    return refuse('try_again', 503)
  }
  return NextResponse.json({ ok: true })
}
