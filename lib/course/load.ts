import type { SupabaseClient } from '@supabase/supabase-js'
import { onAccount } from '@/lib/accounts/rules'
import { isBulletGame, type HomeGame } from '@/lib/home/summary'
import { allRows, MAX_IDS_PER_REQUEST } from '@/lib/supabase/row-cap'
import { one, type OneOrMany } from '@/lib/supabase/embed'
import { buildCourse, type CourseGame, type CourseMove } from './course'
import {
  courseFingerprint,
  courseKey,
  courseStore,
  parseCachedCourse,
  readCachedCourse,
  saveCachedCourse,
  type BuiltCourse,
  type CourseStore,
  type FingerprintGame,
} from './course-cache'

type GameRow = CourseGame & Pick<HomeGame, 'platform' | 'time_control' | 'is_analyzed'> & { game_analyses?: OneOrMany<{ created_at: string | null; id?: string | null }> }

export interface CourseRows {
  games: CourseGame[]
  moves: CourseMove[]
}

const GAME_COLUMNS = 'id, platform, played_at, time_control, user_color, opponent_username, result, is_analyzed, game_analyses(created_at, id)'
const MOVE_COLUMNS = 'game_id, ply_number, san, fen_before, fen_after, eval_before, eval_after, classification'

const MOVES_PER_GAME = 80

type Args = {
  supabase: SupabaseClient
  userId: string
  accountId: string | null | undefined
}

async function readCourseGames({ supabase, userId, accountId }: Args): Promise<FingerprintGame[] | null> {
  const gamesRead = await allRows<GameRow>((a, b) =>
    onAccount(supabase.from('games').select(GAME_COLUMNS).eq('user_id', userId), accountId)
      .eq('is_analyzed', true)
      .order('played_at', { ascending: true })
      .order('id', { ascending: true })
      .range(a, b)
  )
  if (gamesRead.error) {
    console.error('[course] games:', gamesRead.error.message)
    return null
  }
  return gamesRead.data
    .filter(g => g.is_analyzed && g.user_color && !isBulletGame(g as unknown as HomeGame))
    .map(g => ({
      id: g.id,
      user_color: g.user_color,
      result: g.result,
      played_at: g.played_at,
      opponent_username: g.opponent_username ?? null,
      analysed_at: one(g.game_analyses)?.created_at ?? null,
      analysisId: one(g.game_analyses)?.id ?? null,
    }))
}

async function readCourseMoves(supabase: SupabaseClient, ids: readonly string[]): Promise<CourseMove[] | null> {
  const chunks: string[][] = []
  for (let i = 0; i < ids.length; i += MAX_IDS_PER_REQUEST) chunks.push(ids.slice(i, i + MAX_IDS_PER_REQUEST))
  const reads = await Promise.all(
    chunks.map(chunk =>
      allRows<CourseMove>((a, b) =>
        supabase
          .from('moves')
          .select(MOVE_COLUMNS)
          .in('game_id', chunk)
          .order('game_id', { ascending: true })
          .order('ply_number', { ascending: true })
          .order('id', { ascending: true })
          .range(a, b),
        undefined,
        undefined,
        chunk.length * MOVES_PER_GAME
      )
    )
  )
  const failed = reads.find(r => r.error)
  if (failed?.error) {
    console.error('[course] moves:', failed.error.message)
    return null
  }
  return reads.flatMap(r => r.data).map(m => ({
    game_id: m.game_id,
    ply_number: m.ply_number,
    san: m.san,
    fen_before: m.fen_before,
    fen_after: m.fen_after,
    eval_before: m.eval_before === null ? null : Number(m.eval_before),
    eval_after: m.eval_after === null ? null : Number(m.eval_after),
    classification: typeof m.classification === 'string' ? m.classification : null,
  }))
}

const courseGame = (g: FingerprintGame): CourseGame => ({
  id: g.id,
  user_color: g.user_color,
  result: g.result,
  played_at: g.played_at,
  opponent_username: g.opponent_username,
  analysed_at: g.analysed_at,
})

export async function readCourse(args: Args): Promise<CourseRows | null> {
  const games = await readCourseGames(args)
  if (!games) return null
  const moves = await readCourseMoves(args.supabase, games.map(g => g.id))
  if (!moves) return null
  return { games: games.map(courseGame), moves }
}

export async function loadCourse(
  args: Args & {
    withholdReportBoards: boolean
    withSaves?: boolean
    store?: CourseStore | null
  }
): Promise<{ games: CourseGame[]; built: BuiltCourse } | null> {
  const store = args.store !== undefined ? args.store : courseStore()
  const key = courseKey(args.userId, args.accountId, args.withholdReportBoards, args.withSaves)
  const [games, saved] = await Promise.all([readCourseGames(args), readCachedCourse(store, key)])
  if (!games) return null
  const fingerprint = courseFingerprint(games)
  const cached = parseCachedCourse(saved.value, fingerprint, args.withSaves)
  if (cached) return { games: games.map(courseGame), built: cached }
  const moves = await readCourseMoves(args.supabase, games.map(g => g.id))
  if (!moves) return null
  const plain = games.map(courseGame)
  const course = buildCourse(plain, moves, { withholdReportBoards: args.withholdReportBoards, withSaves: args.withSaves })
  const built = { course, analysed: Array.from(new Set(moves.map(m => m.game_id))) }
  if (!saved.failed) await saveCachedCourse(store, key, fingerprint, built)
  return { games: plain, built }
}
