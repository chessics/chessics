import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { loadTimeline } from '@/lib/report/read-timeline'
import { reportV2Enabled } from '@/lib/flags'
import { isUuid } from '@/lib/uuid'

export async function GET(req: NextRequest): Promise<NextResponse> {
  const id = req.nextUrl.searchParams.get('id') ?? ''
  if (!isUuid(id)) return NextResponse.json({ error: 'invalid_id' }, { status: 400 })
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'unauthorized' }, { status: 401 })
  try {
    const timeline = await loadTimeline(supabase, user.id, id, reportV2Enabled())
    return timeline ? NextResponse.json(timeline) : NextResponse.json({ error: 'not_found' }, { status: 404 })
  } catch (err) {
    console.error('[reports/games] read:', err)
    return NextResponse.json({ error: 'read_failed' }, { status: 500 })
  }
}
