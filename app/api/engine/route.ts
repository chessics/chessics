import { checkLimits, ipKey, RATE_LIMITS, tooManyRequests } from '@/lib/ratelimit'
import { createGradingEngine, OWN_ENGINE } from '@/lib/training/grading-engine'

export const dynamic = 'force-dynamic'
export const maxDuration = 15

const MATE_ON_F7 = 'rnbqkbnr/p1ppp2p/8/1p4p1/2B1P3/3P1Q2/PPP2PPP/RN2K1NR w KQkq - 0 6'
const QUIET = 'r2q1rk1/pp2bppp/2n1bn2/2pp4/3P1B2/2PBPN2/PP1N1PPP/R2Q1RK1 w - - 0 10'

export async function GET(req: Request) {
  const limited = await checkLimits([{ rule: RATE_LIMITS.engineCheck, key: ipKey(req.headers) }])
  if (!limited.allowed) return tooManyRequests(limited, { 'Cache-Control': 'no-store' })
  const engine = createGradingEngine()
  const mate = await engine.evaluate(MATE_ON_F7)
  const from = Date.now()
  const quiet = await engine.evaluate(QUIET)
  const ok = Boolean(mate && quiet && mate.pv?.[0]?.endsWith('f7'))
  return Response.json(
    { ok, engine: engine.label === OWN_ENGINE ? 'own' : 'other', depth: quiet?.depth ?? null, ms: Date.now() - from },
    { status: ok ? 200 : 503, headers: { 'Cache-Control': 'public, max-age=0, s-maxage=60' } }
  )
}
