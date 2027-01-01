import { NextResponse, type NextRequest } from 'next/server'
import { Redis } from '@upstash/redis'
import { autoImportEnabled } from '@/lib/flags'
import { importForPlayersAway, isWorker } from '@/lib/import/background'
import { IMPORT_BUDGET_MS } from '@/lib/import/run'
import { createServiceClient } from '@/lib/supabase/service'

export const maxDuration = 30
export const dynamic = 'force-dynamic'

export async function POST(req: NextRequest): Promise<Response> {
  if (!autoImportEnabled() || !isWorker(req.headers.get('authorization'))) {
    return NextResponse.json({ error: 'not_found' }, { status: 404 })
  }
  const redis = new Redis({ url: process.env.UPSTASH_REDIS_REST_URL!, token: process.env.UPSTASH_REDIS_REST_TOKEN! })
  try {
    return NextResponse.json(await importForPlayersAway({ admin: createServiceClient(), redis, deadline: Date.now() + IMPORT_BUDGET_MS }))
  } catch (err) {
    console.error('[import] in the background:', err)
    return NextResponse.json({ error: 'import_failed' }, { status: 500 })
  }
}
