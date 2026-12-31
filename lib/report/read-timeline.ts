import type { SupabaseClient } from '@supabase/supabase-js'
import { pgnSanMoves } from '@/lib/clock'
import { finalBoard } from '@/lib/games/final-board'
import { loadBatchDiagnosis, reportBlundersOf, suddenBlundersOf } from '@/lib/diagnosis/load'
import type { InstanceFacts } from '@/lib/diagnosis/finding'
import { firstPerGame, outOfNowhereSentence, SUDDEN_TAG } from '@/lib/diagnosis/out-of-nowhere'
import { habitVerdict } from '@/lib/diagnosis/verdict'
import type { BatchPatternGroup, Color, Result } from '@/lib/supabase/types'
import type { CourseMove } from '@/lib/course/course'
import { allRows, SUPABASE_MAX_ROWS } from '@/lib/supabase/row-cap'
import { inPlayOrder } from './game-strip'
import { lossesIn, reportHeadline, type ReportHeadline } from './headline'
import { loadLeadMoves } from './lead-moves'
import { loadReasons } from './load-reasons'
import { reasonedFacts, whySentence } from './reason-words'
import { namedGroups } from './named-groups'
import { boardCaption, leadFacts, type BoardFact } from './names'
import type { Timeline } from './timeline'

export interface TimelineRow {
  id: string
  pgn: string
  opponent_username: string | null
  result: Result | null
  played_at: string | null
  time_control: string | null
  user_color: Color | null
}
export type TimelineBlunder = Parameters<typeof suddenBlundersOf>[1][number]

const placement = (fen: string) => fen.split(' ')[0]

export function leadsOf(rows: readonly TimelineRow[], blunders: readonly TimelineBlunder[]): InstanceFacts[] {
  return suddenBlundersOf([...rows] as Parameters<typeof suddenBlundersOf>[0], blunders)
}

export const habitOf = (groups: readonly BatchPatternGroup[], v2: boolean) =>
  namedGroups([...groups].sort((a, b) => b.score - a.score), v2).find((g) => g.recurring) ?? null

export function habitLeads(head: Pick<BatchPatternGroup, 'tag'> | null, instances: ReadonlyMap<string, readonly InstanceFacts[]>): InstanceFacts[] {
  const first = new Map<string, InstanceFacts>()
  for (const i of (head && instances.get(head.tag)) ?? []) {
    const held = first.get(i.gameId)
    if (!held || i.rootPly < held.rootPly) first.set(i.gameId, i)
  }
  return Array.from(first.values())
}

export function suddenLead(leads: readonly InstanceFacts[] | null, gameCount: number): Timeline['lead'] {
  const text = leads && outOfNowhereSentence(leads.length, gameCount)
  return text ? { text, tag: SUDDEN_TAG } : null
}

export const namedLead = (h: ReportHeadline | null): Timeline['lead'] => h && { text: h.text, tag: h.slice, ...(h.line ? { line: h.line } : {}) }

export function timelineOf(rows: readonly TimelineRow[], leads: readonly InstanceFacts[] | null, moves: readonly CourseMove[] | null, marks: 'sudden' | 'habit' = 'sudden', lead: Timeline['lead'] = suddenLead(leads, rows.length), facts: ReadonlyMap<InstanceFacts, BoardFact> = leadFacts(leads ?? [], moves), said: (i: InstanceFacts) => string = () => ''): Timeline {
  const slips = new Map((leads ?? []).map((l) => [l.gameId, l]))
  return {
    marks: leads && marks,
    lead,
    games: inPlayOrder(rows.map((g) => ({ ...g, playedAt: g.played_at }))).map((g) => {
      const l = slips.get(g.id)
      const end = l ? null : finalBoard(g.pgn ?? '')
      return {
        id: g.id,
        opponent: g.opponent_username,
        result: g.result,
        playedAt: g.playedAt,
        timeControl: g.time_control,
        color: g.user_color,
        plies: l || end ? pgnSanMoves(g.pgn ?? '').length || null : null,
        end,
        moment: l
          ? {
              ply: l.rootPly,
              san: l.rootSan,
              board: placement(l.fenBefore),
              squares: l.from && l.to ? [l.from, l.to] : null,
              caption: boardCaption(l, facts.get(l) ?? null, said(l)),
              told: facts.has(l) || said(l) !== '',
            }
          : null,
      }
    }),
  }
}

export interface TimelineReport { game_ids: string[] | null; game_count: number | null; pattern_groups: BatchPatternGroup[] | null }

export async function loadTimeline(
  supabase: SupabaseClient, userId: string, reportId: string, v2: boolean,
  { report: held, verified }: { report?: TimelineReport; verified?: PromiseLike<unknown> } = {},
): Promise<Timeline | null> {
  const { data: report, error } = held ? { data: held, error: null } : await supabase
    .from('batch_reports').select('game_ids, game_count, pattern_groups').eq('user_id', userId).eq('id', reportId)
    .maybeSingle<TimelineReport>()
  if (error) throw new Error(error.message)
  if (!report) return null
  const ids = Array.from(new Set(report.game_ids ?? []))
  if (ids.length === 0) return { games: [], marks: 'sudden', lead: null }
  const [games, blunders] = await Promise.all([
    supabase.from('games').select('id, pgn, opponent_username, result, played_at, time_control, user_color').eq('user_id', userId).in('id', ids),
    allRows<TimelineBlunder>(
      (from, to) => supabase.from('moves').select('game_id, ply_number, san, fen_before, eval_before, eval_after')
        .in('game_id', ids).eq('classification', 'blunder').order('id', { ascending: true }).range(from, to),
      SUPABASE_MAX_ROWS, 20,
    ).catch(() => ({ data: [] as TimelineBlunder[], error: { message: 'threw' } })),
  ])
  if (games.error) throw new Error(games.error.message)
  const rows = (games.data ?? []) as TimelineRow[]
  const counted = blunders.error ? null : reportBlundersOf([...rows] as Parameters<typeof reportBlundersOf>[0], blunders.data)
  const leads = counted && firstPerGame(counted.sudden)
  const gameCount = report.game_count ?? ids.length
  const groups = report.pattern_groups ?? []
  if (leads?.length === 0 && groups.some((g) => g.recurring)) {
    const { data: analyses, error: failed } = await supabase.from('game_analyses').select('id, game_id').in('game_id', ids)
    if (!failed) {
      const known = rows.flatMap((g) => (g.user_color ? [{ ...g, user_color: g.user_color }] : []))
      const { groups: recounted, instances } = await loadBatchDiagnosis(supabase, userId, groups, ids, known, analyses ?? [], verified)
      const head = habitOf(recounted, v2)
      const habit = habitLeads(head, instances)
      if (head && habit.length > 0) return timelineOf(rows, habit, null, 'habit', { text: habitVerdict(head.tag, head.label, head.frequency, gameCount), tag: head.tag })
    }
  }
  const wanted = v2 ? counted?.sudden : leads
  const moves = wanted ? await loadLeadMoves(supabase, wanted) : null
  const { reasons } = v2 ? await loadReasons(wanted ?? [], moves, verified) : { reasons: undefined }
  const { facts, why } = reasonedFacts(wanted ?? [], moves, reasons)
  const lead = v2 && counted ? namedLead(reportHeadline({ ...counted, facts, gameCount, losses: lossesIn(rows) })) : suddenLead(leads, gameCount)
  const said = (i: InstanceFacts) => { const r = why(i); return r ? whySentence(r) : '' }
  return timelineOf(rows, leads, moves, 'sudden', lead, facts, said)
}
