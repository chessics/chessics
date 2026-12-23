import { NextResponse, type NextRequest } from 'next/server'
import { chaptersEnabled } from '@/lib/flags'
import { createClient } from '@/lib/supabase/server'
import { createGradingEngine } from '@/lib/training/grading-engine'
import { NO_STORE_HEADERS } from '@/lib/training/position-payload'
import { courseAnswerChecked, type CourseAnswer } from '@/lib/course/answer'
import type { CourseMove } from '@/lib/course/course'
import { openTry, TRY_REF, tryRefKey } from '@/lib/course/try-ref'

export const dynamic = 'force-dynamic'
export const maxDuration = 15

const UCI = /^[a-h][1-8][a-h][1-8][qrbn]?$/

export async function POST(req: NextRequest) {
  if (!chaptersEnabled()) return NextResponse.json({ error: 'not_found' }, { status: 404, headers: NO_STORE_HEADERS })
  let raw: unknown
  try {
    raw = await req.json()
  } catch {
    return NextResponse.json({ error: 'bad_request' }, { status: 400, headers: NO_STORE_HEADERS })
  }
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    return NextResponse.json({ error: 'bad_request' }, { status: 400, headers: NO_STORE_HEADERS })
  }
  const body = raw as { ref?: unknown; move?: unknown }
  const move = body.move === null ? null : typeof body.move === 'string' && UCI.test(body.move) ? body.move : undefined
  if (typeof body.ref !== 'string' || !TRY_REF.test(body.ref) || move === undefined) {
    return NextResponse.json({ error: 'bad_request' }, { status: 400, headers: NO_STORE_HEADERS })
  }

  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'unauthorized' }, { status: 401, headers: NO_STORE_HEADERS })

  const key = tryRefKey()
  if (!key) return NextResponse.json({ error: 'not_configured' }, { status: 500, headers: NO_STORE_HEADERS })
  const target = openTry(key, user.id, body.ref)
  if (!target) return NextResponse.json({ error: 'not_found' }, { status: 404, headers: NO_STORE_HEADERS })
  const { gameId, ply } = target

  const game = await supabase.from('games').select('id, user_color').eq('id', gameId).eq('user_id', user.id).maybeSingle()
  if (game.error) return NextResponse.json({ error: 'read_failed' }, { status: 500, headers: NO_STORE_HEADERS })
  const color = (game.data as { user_color: 'white' | 'black' | null } | null)?.user_color
  if (!color) return NextResponse.json({ error: 'not_found' }, { status: 404, headers: NO_STORE_HEADERS })

  const rows = await supabase
    .from('moves')
    .select('game_id, ply_number, san, fen_before, fen_after, eval_before, eval_after')
    .eq('game_id', gameId)
    .in('ply_number', [ply - 1, ply])
  if (rows.error) return NextResponse.json({ error: 'read_failed' }, { status: 500, headers: NO_STORE_HEADERS })
  const byPly = new Map(
    ((rows.data ?? []) as CourseMove[]).map(m => [
      m.ply_number,
      { ...m, eval_before: m.eval_before === null ? null : Number(m.eval_before), eval_after: m.eval_after === null ? null : Number(m.eval_after) },
    ])
  )
  const row = byPly.get(ply)
  if (!row) return NextResponse.json({ error: 'not_found' }, { status: 404, headers: NO_STORE_HEADERS })

  const answer = await courseAnswerChecked(row, byPly.get(ply - 1), color, move, createGradingEngine())
  if (answer === 'not_a_chapter_position') return NextResponse.json({ error: 'not_found' }, { status: 404, headers: NO_STORE_HEADERS })
  if (answer === 'illegal_move') return NextResponse.json({ error: 'illegal_move' }, { status: 400, headers: NO_STORE_HEADERS })
  return NextResponse.json(pick(answer), { headers: NO_STORE_HEADERS })
}

function pick(a: CourseAnswer): CourseAnswer {
  return { chapter: a.chapter, rule: a.rule, yours: a.yours, game: a.game }
}
