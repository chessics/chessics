import { ratingGroup } from '@/lib/maia/encode'
import { ratings } from '@/lib/maia/near-you'
import type { Side } from './game'
import type { GameMove, PlayContext } from './context'
import type { EngineKind } from './engine'

export type PlayMode = 'live' | 'fixture'

export interface PlaySetup {
  mode: PlayMode
  gameId: string
  startPly: number
  initialFen: string
  prefix: string[]
  startFen: string
  userColor: Side
  opponentName: string | null
  before: GameMove | null
  after: GameMove | null
  engine: EngineKind
  level: string
  opponentRated: boolean
  result: string | null
  back: { href: string; label: string }
  devQuery: string
}

export function setupFromContext(ctx: PlayContext, o: Pick<PlaySetup, 'mode' | 'engine' | 'result' | 'back'> & { devQuery?: string }): PlaySetup {
  const { gameId, startPly, initialFen, prefix, startFen, userColor, opponentName, before, after } = ctx
  return {
    gameId, startPly, initialFen, prefix, startFen, userColor, opponentName, before, after,
    level: ratings(ratingGroup(ctx.engineElo)),
    opponentRated: ctx.opponentElo !== null, devQuery: '', ...o,
  }
}
