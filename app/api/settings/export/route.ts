import { NextResponse, type NextRequest } from 'next/server'
import { guard, refuse } from '@/lib/settings/guard'
import { exportAll, exportPgn } from '@/lib/settings/account'
import { RATE_LIMITS } from '@/lib/ratelimit'

export const maxDuration = 60

export async function GET(req: NextRequest) {
  const g = await guard(RATE_LIMITS.dataExport)
  if (g.refused) return g.refused
  const games = req.nextUrl.searchParams.get('what') === 'games'
  const day = new Date().toISOString().slice(0, 10)
  const parts = games ? exportPgn(g.supabase, g.user.id) : exportAll(g.supabase, g.user)
  let first: IteratorResult<string>
  try {
    first = await parts.next()
  } catch (err) {
    console.error('[settings/export]', err)
    return refuse('try_again', 503)
  }
  const text = new TextEncoder()
  const body = new ReadableStream<Uint8Array>({
    async pull(controller) {
      try {
        if (first.done) return controller.close()
        controller.enqueue(text.encode(first.value))
        first = await parts.next()
      } catch (err) {
        console.error('[settings/export]', err)
        controller.error(err)
      }
    },
    async cancel() {
      await parts.return(undefined)
    },
  })
  return new NextResponse(body, {
    headers: {
      'Content-Type': games ? 'application/x-chess-pgn; charset=utf-8' : 'application/json; charset=utf-8',
      'Content-Disposition': `attachment; filename="chessics-${games ? 'games' : 'data'}-${day}.${games ? 'pgn' : 'json'}"`,
      'Cache-Control': 'private, no-store',
    },
  })
}
