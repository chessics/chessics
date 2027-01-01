import { NextResponse, type NextRequest } from 'next/server'
import { PROP_PLATFORMS } from '@/lib/analytics/events'
import { track } from '@/lib/analytics/track'
import { clientIp } from '@/lib/ratelimit'

const MINUTE = 60_000
const PER_MINUTE = 20
let seen = new Map<string, number>()
let since = 0

export async function POST(req: NextRequest): Promise<NextResponse> {
  const done = new NextResponse(null, { status: 204 })
  const now = Date.now()
  if (now - since > MINUTE) { seen = new Map(); since = now }
  const who = clientIp(req.headers)
  const count = (seen.get(who) ?? 0) + 1
  seen.set(who, count)
  if (count > PER_MINUTE || Number(req.headers.get('content-length') ?? 0) > 500) return done
  let body: { platform?: unknown; source?: unknown }
  try { body = await req.json() } catch { return done }
  if (typeof body !== 'object' || body === null) return done
  if (body.platform !== undefined && !(PROP_PLATFORMS as readonly unknown[]).includes(body.platform)) return done
  track('game_reviewed', { props: { platform: body.platform, source: body.source } as never })
  return done
}
