import { NextRequest, NextResponse } from 'next/server'
import { Redis } from '@upstash/redis'
import type { GuestSessionResult } from '@/types/guest'
import { trackReportViewed } from '@/lib/analytics/track'
import { readGuestResult } from '@/lib/sync/running'
import { chaptersEnabled, reportV2Enabled } from '@/lib/flags'

const redis = new Redis({
  url: process.env.UPSTASH_REDIS_REST_URL!,
  token: process.env.UPSTASH_REDIS_REST_TOKEN!,
})

export async function GET(req: NextRequest): Promise<NextResponse> {
  const params = new URL(req.url).searchParams
  const sessionToken = params.get('sessionToken')
  if (!sessionToken) {
    return NextResponse.json({ error: 'sessionToken is required' }, { status: 400 })
  }

  const result = await readGuestResult<GuestSessionResult>(redis, sessionToken)
  if (!result) {
    return NextResponse.json({ error: 'not_found' }, { status: 404 })
  }

  const body = withoutTrainingPositions(result)
  if (params.get('for') !== 'signup') trackReportViewed(sessionToken)
  if (!reportV2Enabled()) return NextResponse.json(body)
  return NextResponse.json({
    ...body,
    reportV2: true,
    ...(chaptersEnabled() ? { reportV2ChapterLinks: true } : {}),
  })
}

function withoutTrainingPositions(result: GuestSessionResult) {
  return {
    ...result,
    games: result.games.map(g => {
      // eslint-disable-next-line @typescript-eslint/no-unused-vars -- dropped on purpose
      const { training_positions, best_moves, ...analysis } = g.analysis_data as typeof g.analysis_data & {
        best_moves?: unknown
      }
      return { ...g, analysis_data: analysis }
    }),
  }
}
