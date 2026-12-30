import type { ReportHeadline } from '@/lib/report/headline'
import type { SupabaseClient } from '@supabase/supabase-js'
import { allRows, MAX_IDS_PER_REQUEST } from '@/lib/supabase/row-cap'
import type { ReportGame } from '@/lib/workbench/early-rows'
import { onAccount } from '@/lib/accounts/rules'
import { userNameFromGames } from '@/lib/sync/user-from-games'
import { SUDDEN_TAG } from '@/lib/diagnosis/out-of-nowhere'
import {
  clockInLosses,
  habitCost,
  habitCostLine,
  openingsRecord,
  opponentsRecord,
  ratingChanges,
  ratingSeries,
  recentSummary,
  windowStart,
  withoutBullet,
  type HomeGame,
  type OpeningRow,
  type OpponentsRecord,
  type RatingSeries,
  type RecentMove,
  type RecentSummary,
} from './summary'

export { HOME_SEEN_COOKIE } from './cookie'
export const RECENT_GAMES = 5
const CLOCK_PGN_READS = 40

export interface HomeHabit {
  label: string
  tag: string
  batchId: string
  games: number
  lossesOnly?: boolean
  lost: string[] | null
  rest: string | null
  said?: { text: string; slice: string; where: string;  of: number }
}

export interface RecentCard {
  id: string
  at: string | null
  result: HomeGame['result']
  opponent: string | null
  timeControl: string | null
  change: number | null
  isNew: boolean
  summary: RecentSummary
}

export interface HomeData {
  name: string | null
  series: RatingSeries[]
  habit: HomeHabit | null
  gameDays: Array<{ at: string; marked: boolean }>
  trainingDays: string[] | null
  recent: RecentCard[]
  openings: OpeningRow[]
  opponents: OpponentsRecord
  clock: Array<{ id: string; low: boolean }> | null
}

export interface HeadlineGroup {
  tag: string
  label: string
  gameIds: string[]
}

const GAME_COLUMNS =
  'id, platform, played_at, time_control, opening_name, user_color, opponent_username, result, user_rating_at_time, opponent_rating_at_time, is_analyzed'

const EARLY_GAME_COLUMNS = `${GAME_COLUMNS}, game_analyses(id)`
const MOVE_COLUMNS = 'ply_number, eval_before, eval_after, classification'
type MoveRow = { ply_number: number; eval_before: number | null; eval_after: number | null; classification: string | null }
const EARLY_RECENT_GAMES = 8
const EARLY_LOSSES = 70

export interface HomeRows {
  games: HomeGame[]
  moves: Map<string, RecentMove[] | null>
  lossPgns: Map<string, string> | null
  trainingDays: string[] | null
  named: string | null
}

const recentOf = (games: HomeGame[]) => games.filter((g) => g.played_at).slice(0, RECENT_GAMES)
const lossesOf = (games: HomeGame[], from: number) =>
  games.filter((g) => g.played_at && Date.parse(g.played_at) >= from && g.result === 'loss' && g.user_color).slice(0, CLOCK_PGN_READS)

export async function loadHome(args: {
  supabase: SupabaseClient
  userId: string
  accountId: string | null | undefined
  accountName: string | null
  headline: HeadlineGroup | null
  batchId: string | null
  lastSeen: number | null
  now: number
}): Promise<HomeData | null> {
  const rows = await readHome(args)
  return rows && buildHome(rows, args)
}

type StartedGame = HomeGame & { account_id?: string | null } & Pick<ReportGame, 'game_analyses'>

const heldRows = <T extends { id: string }>(read: PromiseLike<{ data: T[] | null; error: unknown }>): Promise<Map<string, T>> =>
  Promise.resolve(read).then(
    ({ data, error }) => new Map(error ? [] : (data ?? []).map((r) => [r.id, r])),
    () => new Map()
  )

export function startedGames(started: ReturnType<typeof startHomeReads>): Promise<Map<string, ReportGame>> {
  return heldRows(started.games)
}

export function startHomeReads(args: { supabase: SupabaseClient; userId: string; scoped: boolean; accountId?: string | null; now: number }) {
  const { supabase, userId } = args
  const training = allRows<{ created_at: string; id: string }>((a, b) =>
    supabase
      .from('interactions')
      .select('id, created_at')
      .eq('user_id', userId)
      .gte('created_at', new Date(windowStart(args.now)).toISOString())
      .order('created_at', { ascending: true })
      .order('id', { ascending: true })
      .range(a, b)
  )
  const games = allRows<StartedGame>((a, b) =>
    onAccount(supabase.from('games').select(args.scoped ? `${EARLY_GAME_COLUMNS}, account_id` : EARLY_GAME_COLUMNS).eq('user_id', userId), args.accountId)
      .order('played_at', { ascending: false })
      .order('id', { ascending: true })
      .range(a, b)
      .returns<StartedGame[]>()
  )
  const newest = (columns: string, limit: number) =>
    onAccount(supabase.from('games').select(columns).eq('user_id', userId), args.accountId)
      .order('played_at', { ascending: false, nullsFirst: false })
      .order('id', { ascending: true })
      .limit(limit)
  const recentMoves = heldRows(
    newest(`id, moves(${MOVE_COLUMNS})`, EARLY_RECENT_GAMES)
      .order('ply_number', { referencedTable: 'moves', ascending: true })
      .returns<{ id: string; moves: MoveRow[] }[]>()
  )
  const lossPgns = heldRows(
    newest('id, pgn', EARLY_LOSSES)
      .eq('result', 'loss')
      .gte('played_at', new Date(windowStart(args.now)).toISOString())
      .returns<{ id: string; pgn: string }[]>()
  )
  training.catch(() => undefined)
  games.catch(() => undefined)
  return { training, games, recentMoves, lossPgns }
}

export async function readHome(args: {
  supabase: SupabaseClient
  userId: string
  accountId: string | null | undefined
  accountName: string | null
  now: number
  started?: ReturnType<typeof startHomeReads>
}): Promise<HomeRows | null> {
  const { supabase, userId, accountId, now } = args
  const from = windowStart(now)
  const started = args.started ?? startHomeReads({ supabase, userId, scoped: false, accountId, now })
  const trainingRead = started.training
  const gamesRead = await started.games
  if (gamesRead.error) {
    console.error('[home] games:', gamesRead.error.message)
    return null
  }
  const own = args.started && accountId !== undefined ? gamesRead.data.filter((g) => g.account_id === accountId && accountId !== null) : gamesRead.data
  const games = withoutBullet(own)
  const recentGames = recentOf(games)
  const losses = lossesOf(games, from)

  const [movesByGame, lossPgns, training, nameRow] = await Promise.all([
    Promise.all(
      recentGames.map(async (g) => {
        if (!g.is_analyzed) return [g.id, [] as RecentMove[]] as const
        const held = (await started.recentMoves).get(g.id)?.moves
        const { data, error } = held?.length
          ? { data: held, error: null }
          : await supabase.from('moves').select(MOVE_COLUMNS).eq('game_id', g.id).order('ply_number', { ascending: true }).returns<MoveRow[]>()
        if (error) return [g.id, null] as const
        const moves = (data ?? []).map((m) => ({
          ply: m.ply_number,
          eval_before: m.eval_before === null ? null : Number(m.eval_before),
          eval_after: m.eval_after === null ? null : Number(m.eval_after),
          classification: m.classification,
        }))
        return [g.id, moves] as const
      })
    ),
    started.lossPgns.then((held) => readPgns(supabase, losses.map((g) => g.id), held)),
    trainingRead,
    args.accountName || recentGames.length === 0
      ? Promise.resolve(null)
      : supabase.from('games').select('pgn, platform, user_color').eq('id', recentGames[0].id).maybeSingle(),
  ])

  const named =
    nameRow && 'data' in nameRow && nameRow.data
      ? userNameFromGames([nameRow.data as { pgn: string; platform: string; user_color: 'white' | 'black' | null }])?.username ?? null
      : null

  return {
    games,
    moves: new Map(movesByGame),
    lossPgns,
    trainingDays: training.error ? null : training.data.map((r) => r.created_at),
    named,
  }
}

function suddenHeadline(
  games: readonly HomeGame[],
  ids: readonly string[],
  changes: ReadonlyMap<string, number | null>,
  named: ReportHeadline | null
): (HeadlineGroup & Pick<HomeHabit, 'said'> & { lossesOnly: boolean }) | null {
  const has = new Set(named?.gameIds ?? ids)
  const found = games.filter((g) => has.has(g.id))
  if (found.length === 0) return null
  const losses = found.filter((g) => g.result === 'loss').map((g) => g.id)
  const lossesOnly = !!habitCostLine(habitCost(games, new Set(losses), changes))?.lost.length
  return { tag: SUDDEN_TAG, label: 'Sudden blunders', gameIds: lossesOnly ? losses : found.map((g) => g.id), lossesOnly,
    ...(named ? { said: { text: named.text, slice: named.slice, where: named.where, of: named.gameIds.length } } : {}) }
}

export function buildHome(
  rows: HomeRows,
  args: {
    accountName: string | null
    headline: HeadlineGroup | null
    suddenGameIds?: string[] | null
    named?: ReportHeadline | null
    batchId: string | null
    lastSeen: number | null
    now: number
  }
): HomeData {
  const { batchId, now } = args
  const { games, moves, lossPgns } = rows
  const from = windowStart(now)
  const changes = ratingChanges(games)
  const sudden = args.headline ? null : suddenHeadline(games, args.suddenGameIds ?? [], changes, args.named ?? null)
  const headline = args.headline ?? sudden
  const habitIds = new Set(headline?.gameIds ?? [])
  const inWindow = games.filter((g) => g.played_at && Date.parse(g.played_at) >= from)
  const recentGames = recentOf(games)
  const losses = lossesOf(games, from)

  const recent: RecentCard[] = recentGames.flatMap((g) => {
    const m = moves.get(g.id)
    if (m === null) return []
    return [
      {
        id: g.id,
        at: g.played_at,
        result: g.result,
        opponent: g.opponent_username,
        timeControl: g.time_control,
        change: changes.get(g.id) ?? null,
        isNew: args.lastSeen !== null && !!g.played_at && Date.parse(g.played_at) > args.lastSeen,
        summary: recentSummary(g, m ?? [], !sudden && habitIds.has(g.id)),
      },
    ]
  })

  let habit: HomeHabit | null = null
  if (headline && batchId) {
    const line = habitCostLine(habitCost(games, habitIds, changes))
    habit = {
      label: headline.label,
      tag: headline.tag,
      batchId,
      games: games.filter((g) => habitIds.has(g.id)).length,
      lossesOnly: sudden?.lossesOnly ?? false,
      lost: line ? line.lost : null,
      rest: line ? line.rest : null,
      ...(sudden?.said ? { said: sudden.said } : {}),
    }
  }

  let clock: HomeData['clock'] = null
  if (lossPgns) {
    clock = clockInLosses(
      losses.flatMap((g) => {
        const pgn = lossPgns.get(g.id)
        return pgn && g.user_color && g.played_at ? [{ id: g.id, at: g.played_at, pgn, user_color: g.user_color }] : []
      })
    )
  }

  return {
    name: args.accountName ?? rows.named,
    series: ratingSeries(games, habitIds, from),
    habit,
    gameDays: inWindow.map((g) => ({ at: g.played_at as string, marked: habitIds.has(g.id) })),
    trainingDays: rows.trainingDays,
    recent,
    openings: openingsRecord(games, from),
    opponents: opponentsRecord(games, from),
    clock,
  }
}

async function readPgns(supabase: SupabaseClient, wanted: string[], held: ReadonlyMap<string, { pgn: string }>): Promise<Map<string, string> | null> {
  const out = new Map<string, string>()
  const ids = wanted.filter((id) => {
    const row = held.get(id)
    if (row) out.set(id, row.pgn)
    return !row
  })
  for (let i = 0; i < ids.length; i += MAX_IDS_PER_REQUEST) {
    const { data, error } = await supabase.from('games').select('id, pgn').in('id', ids.slice(i, i + MAX_IDS_PER_REQUEST))
    if (error) return null
    for (const r of (data ?? []) as Array<{ id: string; pgn: string }>) out.set(r.id, r.pgn)
  }
  return out
}
