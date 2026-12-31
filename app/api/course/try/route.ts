import { NextResponse, type NextRequest } from 'next/server'
import { finishAnswer } from '@/lib/course/answer'
import { finishBody, parseFinishRequest } from '@/lib/course/finish-route'
import { openFinish, writeTry } from '@/lib/course/tries'
import { tryRefKey } from '@/lib/course/try-ref'
import { readTryRows } from '@/lib/course/try-rows'
import { courseCheckEnabled } from '@/lib/flags'
import { checkLimits, RATE_LIMITS, tooManyRequests, userKey } from '@/lib/ratelimit'
import { createClient } from '@/lib/supabase/server'
import { createGradingEngine } from '@/lib/training/grading-engine'
import { NO_STORE_HEADERS } from '@/lib/training/position-payload'

export const dynamic = 'force-dynamic'
export const maxDuration = 15

const no = (error: string, status: number) => NextResponse.json({ error }, { status, headers: NO_STORE_HEADERS })

export async function POST(req: NextRequest) {
  if (!courseCheckEnabled()) return no('not_found', 404)
  const body = parseFinishRequest(await req.json().catch(() => null))
  if (!body) return no('bad_request', 400)

  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return no('unauthorized', 401)
  const limited = await checkLimits([{ rule: RATE_LIMITS.course, key: userKey(user.id) }])
  if (!limited.allowed) return tooManyRequests(limited, NO_STORE_HEADERS)
  const key = tryRefKey()
  if (!key) return no('not_configured', 500)
  const target = openFinish(key, user.id, body.ref)
  if (!target) return no('not_found', 404)

  const read = await readTryRows(supabase, user.id, target.gameId, target.ply)
  if (read === 'failed') return no('read_failed', 500)
  if (!read) return no('not_found', 404)

  const done = await finishAnswer(target, read.row, read.previous, body.move, createGradingEngine(), !read.trained)
  if (done === 'illegal_move') return no('illegal_move', 400)
  if (!(await writeTry(user.id, target, { move: body.move, result: done.result, ms: body.ms }))) return no('write_failed', 500)
  return NextResponse.json(finishBody(done.answer, done.result), { headers: NO_STORE_HEADERS })
}
