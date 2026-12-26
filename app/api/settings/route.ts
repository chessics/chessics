import { NextResponse } from 'next/server'
import { guard } from '@/lib/settings/guard'
import { accountSummary } from '@/lib/settings/account'

export async function GET() {
  const g = await guard(null)
  if (g.refused) return g.refused
  return NextResponse.json(await accountSummary(g.supabase, g.user), { headers: { 'Cache-Control': 'private, no-store' } })
}
