import { NextRequest, NextResponse } from 'next/server'
import { Redis } from '@upstash/redis'
import { createClient } from '@/lib/supabase/server'
import { batchGameIdsKey } from '@/lib/sync/batch-games'
import { reportOfGames } from '@/lib/sync/finish'

const redis = new Redis({
  url: process.env.UPSTASH_REDIS_REST_URL!,
  token: process.env.UPSTASH_REDIS_REST_TOKEN!,
})

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const RECENT_REPORTS = 10

export async function GET(req: NextRequest): Promise<NextResponse> {
  const jobId = req.nextUrl.searchParams.get('jobId') ?? ''
  if (!UUID.test(jobId)) return NextResponse.json({ error: 'invalid_job' }, { status: 400 })

  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'signed_out' }, { status: 401 })

  try {
    const raw = await redis.get(batchGameIdsKey(jobId))
    const ids = (typeof raw === 'string' ? JSON.parse(raw) : raw) as string[] | null
    if (!Array.isArray(ids)) return NextResponse.json({ reportId: null })
    const { data, error } = await supabase
      .from('batch_reports')
      .select('id, game_ids')
      .eq('user_id', user.id)
      .order('generated_at', { ascending: false })
      .limit(RECENT_REPORTS)
    if (error) throw new Error(error.message)
    return NextResponse.json({ reportId: reportOfGames(data ?? [], ids) })
  } catch (err) {
    console.error('[sync/report]', err)
    return NextResponse.json({ error: 'read_failed' }, { status: 500 })
  }
}
