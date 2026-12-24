import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { finalBoard } from '@/lib/games/final-board'
import { MAX_BOARDS, type FinalBoard } from '@/lib/analyze/wall'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export async function GET(req: NextRequest): Promise<NextResponse> {
  const ids = Array.from(new Set((req.nextUrl.searchParams.get('ids') ?? '').split(','))).filter((id) => UUID.test(id))
  if (ids.length === 0 || ids.length > MAX_BOARDS) return NextResponse.json({ error: 'invalid_ids' }, { status: 400 })

  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'unauthorized' }, { status: 401 })

  const { data, error } = await supabase.from('games').select('id, pgn').eq('user_id', user.id).in('id', ids)
  if (error) {
    console.error('[games/boards] read:', error)
    return NextResponse.json({ error: 'read_failed' }, { status: 500 })
  }
  const boards: Record<string, FinalBoard | null> = {}
  for (const g of (data ?? []) as { id: string; pgn: string }[]) boards[g.id] = finalBoard(g.pgn)
  return NextResponse.json({ boards }, { headers: { 'Cache-Control': 'private, max-age=3600' } })
}
