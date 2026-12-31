import type { GuestReportResult, GuestSessionResult } from '@/types/guest'
import type { CourseMove } from '../course/course'
import type { InstanceFacts } from './finding'
import { evalCp } from '../eval-cp'
import type { Reasons } from '../report/reason-words'
import { boardRejects, makeInstance, noteStandAlone, notARealChain, type MoveFacts, type StandAloneByTag } from './instance'
import { firstPerGame, reportBlunders, type ReportBlunders } from './out-of-nowhere'
import { hasEngineEvals, sittingReport, type BlunderMove, type HistoryGame, type ScopeGame, type SittingReport } from './sittings'

const gameMoves = (g: GuestSessionResult['games'][number]) =>
  Array.isArray(g.analysis_data?.moves)
    ? g.analysis_data.moves.map((m) => ({ ...m, eval_before: evalCp(m.eval_before), eval_after: evalCp(m.eval_after) }))
    : []

export function canonicalGuestResult<T extends GuestSessionResult>(result: T): T {
  const stored = Array.isArray(result.games) ? result.games : []
  const byId = new Map<string, GuestSessionResult['games'][number]>()
  for (const g of stored) {
    const id = g?.analysis_data?.gameId
    if (typeof id === 'string' && !byId.has(id)) byId.set(id, g)
  }
  const order = Array.isArray(result.batch_report?.game_ids) ? result.batch_report.game_ids : []
  const ids = Array.from(new Set([...order.filter((id) => byId.has(id)), ...Array.from(byId.keys())]))
  const games = ids.map((id) => byId.get(id)!)
  const storedCount = result.batch_report?.game_count
  return {
    ...result,
    games,
    pattern_groups: Array.isArray(result.pattern_groups) ? result.pattern_groups : [],
    batch_report: {
      ...result.batch_report,
      game_ids: ids,
      game_count: games.length > 0 && storedCount !== games.length ? games.length : storedCount,
    },
  }
}

export function guestInstances(result: GuestSessionResult, standAlone?: StandAloneByTag, notOnBoard?: StandAloneByTag): Map<string, InstanceFacts[]> {
  const out = new Map<string, InstanceFacts[]>()
  const groupGames = new Map((Array.isArray(result.pattern_groups) ? result.pattern_groups : []).map((g) => [g.tag, new Set(g.gameIds)]))
  for (const game of result.games) {
    const data = game.analysis_data
    const gameId = data.gameId
    const byRoot = new Map<number, { tag: string | null; terminal: number }>()
    for (const r of data.root_cause_records ?? []) {
      const prev = byRoot.get(r.rootPly)
      if (!prev || r.blunderPly < prev.terminal) byRoot.set(r.rootPly, { tag: r.patternTag, terminal: r.blunderPly })
    }
    const movesByPly = new Map<number, MoveFacts>(gameMoves(game).map((m) => [m.ply_number, m]))
    const facts = {
      id: gameId,
      played_at: game.played_at,
      opponent_username: game.opponent_username,
      result: game.result,
      user_color: game.user_color,
    }
    for (const [rootPly, { tag, terminal }] of Array.from(byRoot)) {
      if (!tag || !groupGames.get(tag)?.has(gameId)) continue
      if (notARealChain(facts, movesByPly, rootPly, terminal)) noteStandAlone(standAlone, tag, gameId)
      const instance = makeInstance(facts, movesByPly, rootPly, terminal)
      if (!instance) continue
      if (boardRejects(tag, instance)) {
        noteStandAlone(notOnBoard ?? standAlone, tag, gameId)
        continue
      }
      out.set(tag, [...(out.get(tag) ?? []), instance])
    }
  }
  return out
}

export function guestFatigue(result: GuestSessionResult): SittingReport | null {
  const history: HistoryGame[] = result.games.map((g) => ({
    id: g.analysis_data.gameId,
    platform: g.platform,
    playedAt: g.played_at,
    timeControl: g.time_control,
  }))
  const scope: ScopeGame[] = result.games.map((g) => {
    const moves = gameMoves(g)
    return {
      id: g.analysis_data.gameId,
      playedAt: g.played_at,
      opponent: g.opponent_username,
      result: g.result,
      userColor: g.user_color,
      analysed: moves.length > 0,
      evaluated: hasEngineEvals(moves),
    }
  })
  const blunders: BlunderMove[] = result.games.flatMap((g) =>
    gameMoves(g)
      .filter((m) => m.classification === 'blunder')
      .map((m) => ({ gameId: g.analysis_data.gameId, ply: m.ply_number, evalBefore: m.eval_before, evalAfter: m.eval_after }))
  )
  return sittingReport(history, scope, blunders, 'report')
}

export const guestSuddenBlunders = (result: GuestSessionResult): InstanceFacts[] => firstPerGame(guestBlunders(result).sudden)

export function guestBlunders(result: GuestSessionResult): ReportBlunders {
  const games = result.games.map((g) => ({
    id: g.analysis_data.gameId,
    played_at: g.played_at,
    opponent_username: g.opponent_username,
    result: g.result,
    user_color: g.user_color,
  }))
  const blunders = result.games.flatMap((g) =>
    gameMoves(g)
      .filter((m) => m.classification === 'blunder')
      .map((m) => ({
        gameId: g.analysis_data.gameId,
        ply: m.ply_number,
        san: m.san,
        fenBefore: m.fen_before,
        evalBefore: m.eval_before,
        evalAfter: m.eval_after,
      }))
  )
  return reportBlunders(games, blunders)
}

export function guestLeadMoves(result: GuestSessionResult): CourseMove[] {
  return result.games.flatMap((g) =>
    gameMoves(g).map((m) => ({
      game_id: g.analysis_data.gameId,
      ply_number: m.ply_number,
      san: m.san,
      fen_before: m.fen_before,
      fen_after: m.fen_after,
      eval_before: m.eval_before,
      eval_after: m.eval_after,
    }))
  )
}

export function guestOutOfNowhere(result: GuestSessionResult): number {
  return guestSuddenBlunders(result).length
}

export const guestReasons = (result: GuestReportResult): Reasons | undefined => (result.reasons ? new Map(Object.entries(result.reasons)) : undefined)
