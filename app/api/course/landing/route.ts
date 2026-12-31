import { NextResponse, type NextRequest } from 'next/server'
import { chaptersEnabled } from '@/lib/flags'
import { checkLimits, RATE_LIMITS, tooManyRequests, userKey } from '@/lib/ratelimit'
import { createClient } from '@/lib/supabase/server'
import { createGradingEngine } from '@/lib/training/grading-engine'
import { NO_STORE_HEADERS } from '@/lib/training/position-payload'
import type { CourseMove } from '@/lib/course/course'
import { landingAnswerChecked } from '@/lib/course/landing-lesson'
import { coachBody, landingAnswerBody, parseLandingRequest } from '@/lib/course/landing-route'
import { openTry, tryRefKey } from '@/lib/course/try-ref'

export const dynamic = 'force-dynamic'
export const maxDuration = 15

const fail = (error: string, status: number) => NextResponse.json({ error }, { status, headers: NO_STORE_HEADERS })

export async function POST(req: NextRequest) {
  if (!chaptersEnabled()) return fail('not_found', 404)
  let raw: unknown
  try {
    raw = await req.json()
  } catch {
    return fail('bad_request', 400)
  }
  const body = parseLandingRequest(raw)
  if (!body) return fail('bad_request', 400)

  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return fail('unauthorized', 401)
  const limited = await checkLimits([{ rule: RATE_LIMITS.course, key: userKey(user.id) }])
  if (!limited.allowed) return tooManyRequests(limited, NO_STORE_HEADERS)

  if (body.kind === 'coach') {
    const answer = coachBody(body.step, body.action)
    return answer ? NextResponse.json(answer, { headers: NO_STORE_HEADERS }) : fail('bad_request', 400)
  }

  const key = tryRefKey()
  if (!key) return fail('not_configured', 500)
  const target = openTry(key, user.id, body.ref)
  if (!target) return fail('not_found', 404)
  const { gameId, ply } = target

  const game = await supabase.from('games').select('id, user_color').eq('id', gameId).eq('user_id', user.id).maybeSingle()
  if (game.error) return fail('read_failed', 500)
  const color = (game.data as { user_color: 'white' | 'black' | null } | null)?.user_color
  if (!color) return fail('not_found', 404)

  const rows = await supabase
    .from('moves')
    .select('game_id, ply_number, san, fen_before, fen_after, eval_before, eval_after')
    .eq('game_id', gameId)
    .in('ply_number', [ply - 1, ply, ply + 1])
  if (rows.error) return fail('read_failed', 500)
  const byPly = new Map(
    ((rows.data ?? []) as CourseMove[]).map(m => [
      m.ply_number,
      { ...m, eval_before: m.eval_before === null ? null : Number(m.eval_before), eval_after: m.eval_after === null ? null : Number(m.eval_after) },
    ])
  )
  const row = byPly.get(ply)
  if (!row) return fail('not_found', 404)

  const answer = await landingAnswerChecked(row, byPly.get(ply - 1), byPly.get(ply + 1), color, body.move, createGradingEngine())
  if (answer === 'not_a_lesson_position') return fail('not_found', 404)
  if (answer === 'illegal_move') return fail('illegal_move', 400)
  return NextResponse.json(landingAnswerBody(answer), { headers: NO_STORE_HEADERS })
}
