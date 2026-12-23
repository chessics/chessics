import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { gameReplay } from '@/lib/games/read-replay'
import { MAX_REPLAYS, type GameReplay } from '@/lib/games/replay'
import type { Result } from '@/lib/supabase/types'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export async function GET(req: NextRequest): Promise<NextResponse> {
  const ids = Array.from(new Set((req.nextUrl.searchParams.get('ids') ?? '').split(','))).filter((id) => UUID.test(id))
  if (ids.length === 0 || ids.length > MAX_REPLAYS) return NextResponse.json({ error: 'invalid_ids' }, { status: 400 })

  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'unauthorized' }, { status: 401 })

  const { data, error } = await supabase.from('games').select('id, pgn, result').eq('user_id', user.id).in('id', ids)
  if (error) {
    console.error('[games/replay] read:', error)
    return NextResponse.json({ error: 'read_failed' }, { status: 500 })
  }
  const replays: Record<string, GameReplay | null> = {}
  for (const g of (data ?? []) as { id: string; pgn: string; result: Result | null }[]) replays[g.id] = gameReplay(g.pgn, g.result)
  return NextResponse.json({ replays }, { headers: { 'Cache-Control': 'private, max-age=3600' } })
}
