import { NextRequest, NextResponse } from 'next/server'
import { Redis } from '@upstash/redis'
import { finalBoard } from '@/lib/games/final-board'
import { gameEndSentence } from '@/lib/review/walk'
import { batchGamesKey, type BatchGame, type StoredBatchGame } from '@/lib/sync/batch-games'

const redis = new Redis({
  url: process.env.UPSTASH_REDIS_REST_URL!,
  token: process.env.UPSTASH_REDIS_REST_TOKEN!,
})

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export async function GET(req: NextRequest): Promise<NextResponse> {
  const jobId = req.nextUrl.searchParams.get('jobId') ?? ''
  if (!UUID.test(jobId)) return NextResponse.json({ error: 'invalid_job' }, { status: 400 })

  let raw: unknown
  try {
    raw = await redis.get(batchGamesKey(jobId))
  } catch (err) {
    console.error('[sync/games] redis error:', err)
    return NextResponse.json({ error: 'read_failed' }, { status: 500 })
  }
  const stored = (typeof raw === 'string' ? JSON.parse(raw) : raw) as StoredBatchGame[] | null
  if (!Array.isArray(stored)) return NextResponse.json({ error: 'not_found' }, { status: 404 })

  const games: BatchGame[] = stored.map((g) => ({
    ...g,
    ending: gameEndSentence(g.result, g.pgn),
    final: finalBoard(g.pgn),
  }))
  return NextResponse.json({ games }, { headers: { 'Cache-Control': 'private, max-age=3600' } })
}
