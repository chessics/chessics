import type { SupabaseClient, User } from '@supabase/supabase-js'
import { one } from '@/lib/supabase/embed'
import { cleanStored, DEFAULT_LEVEL, DEFAULT_PREFS } from './prefs'

export interface AccountSummary {
  email: string | null
  pendingEmail: string | null
  since: string
  level: number
  counts: { games: number | null; analyzed: number | null; reports: number | null; answers: number | null }
  prefs: unknown
}

export async function accountSummary(supabase: SupabaseClient, user: User): Promise<AccountSummary> {
  const count = async (table: string, analyzed = false): Promise<number | null> => {
    const all = supabase.from(table).select('id', { count: 'exact', head: true }).eq('user_id', user.id)
    const { count: n, error } = await (analyzed ? all.eq('is_analyzed', true) : all)
    return error ? null : n ?? null
  }
  const [games, analyzed, reports, answers, profile] = await Promise.all([
    count('games'),
    count('games', true),
    count('batch_reports'),
    count('interactions'),
    supabase.from('profiles').select('preferred_calibration_override, calibration_level').eq('id', user.id).maybeSingle(),
  ])
  const p = profile.data as { preferred_calibration_override: number | null; calibration_level: number | null } | null
  return {
    email: user.email ?? null,
    pendingEmail: user.new_email ?? null,
    since: user.created_at,
    level: p?.preferred_calibration_override ?? p?.calibration_level ?? DEFAULT_LEVEL,
    counts: { games, analyzed, reports, answers },
    prefs: user.user_metadata?.prefs ?? null,
  }
}

interface ExportGame {
  id: string
  pgn: string
  platform: string
  platform_game_id: string | null
  played_at: string | null
  time_control: string | null
  opening_name: string | null
  user_color: string | null
  opponent_username: string | null
  result: string | null
  user_rating_at_time: number | null
  opponent_rating_at_time: number | null
  is_analyzed: boolean
  game_analyses?: { overall_accuracy: number | string | null } | { overall_accuracy: number | string | null }[] | null
}

export class ExportError extends Error {}

const EXPORT_ROWS = 500

const isMissingTable = (error: { code?: string }) => error.code === '42P01' || error.code === 'PGRST205'

async function* pages<T>(supabase: SupabaseClient, table: string, columns: string, userId: string, order: string, newest = false): AsyncGenerator<T[]> {
  for (let from = 0; ; from += EXPORT_ROWS) {
    const { data, error } = await supabase
      .from(table)
      .select(columns)
      .eq('user_id', userId)
      .order(order, { ascending: !newest, nullsFirst: false })
      .order('id', { ascending: true })
      .range(from, from + EXPORT_ROWS - 1)
    if (error && isMissingTable(error)) return
    if (error) throw new ExportError(error.message)
    const rows = (data ?? []) as unknown as T[]
    if (rows.length > 0) yield rows
    if (rows.length < EXPORT_ROWS) return
  }
}

const GAME_COLUMNS =
  'id, pgn, platform, platform_game_id, played_at, time_control, opening_name, user_color, opponent_username, result, user_rating_at_time, opponent_rating_at_time, is_analyzed, game_analyses(overall_accuracy)'

export async function* exportPgn(supabase: SupabaseClient, userId: string): AsyncGenerator<string> {
  for await (const games of pages<ExportGame>(supabase, 'games', GAME_COLUMNS, userId, 'played_at', true)) {
    const text = games.map((g) => g.pgn.trim()).filter(Boolean).map((pgn) => `${pgn}\n\n`).join('')
    if (text) yield text
  }
}

export async function* exportAll(supabase: SupabaseClient, user: User, now: Date = new Date()): AsyncGenerator<string> {
  const accounts = pages<Record<string, unknown>>(supabase, 'sync_accounts', 'id, platform, username, created_at', user.id, 'created_at')
  const firstAccounts = await accounts.next()
  const kept = cleanStored(user.user_metadata?.prefs)
  const head = {
    exported_at: now.toISOString(),
    note: 'Training positions you have not answered yet are left out, so this file cannot give one away.',
    account: { email: user.email ?? null, created_at: user.created_at },
    settings: { theme: kept?.theme ?? 'system', ...DEFAULT_PREFS, ...kept?.prefs },
  }
  yield JSON.stringify(head, null, 1).replace(/\n\}$/, '')
  async function* list<T>(name: string, rows: AsyncGenerator<T[]>, shape: (row: T) => unknown = (row) => row): AsyncGenerator<string> {
    yield `,\n "${name}": [`
    let first = true
    for await (const page of rows) {
      yield (first ? '\n' : ',\n') + page.map((row) => `  ${JSON.stringify(shape(row))}`).join(',\n')
      first = false
    }
    yield first ? ']' : '\n ]'
  }
  yield* list('chess_accounts', (async function* () {
    if (!firstAccounts.done) yield firstAccounts.value
    yield* accounts
  })())
  yield* list('games', pages<ExportGame>(supabase, 'games', GAME_COLUMNS, user.id, 'played_at', true), ({ game_analyses, ...g }) => ({ ...g, accuracy: one(game_analyses)?.overall_accuracy ?? null }))
  yield* list('reports', pages(supabase, 'batch_reports', 'id, generated_at, game_count, overall_accuracy, claude_narrative, game_ids', user.id, 'generated_at'))
  yield* list('training_answers', pages(supabase, 'interactions', 'id, created_at, game_id, fen, side_to_move, drawn_moves, chosen_move, declared_goal, correct, time_to_commit_ms, prior_exposures', user.id, 'created_at'))
  yield* list('play_outs', pages(supabase, 'play_sessions', 'id, created_at, game_id, start_ply, start_fen, user_color, opponent_elo, user_elo, moves, outcome', user.id, 'created_at'))
  yield* list('course_chapters', pages(supabase, 'course_progress', 'id, chapter, practice_finished_at', user.id, 'practice_finished_at'))
  yield* list('course_answers', pages(supabase, 'course_tries', 'id, created_at, chapter, game_id, ply_number, stage, move, result', user.id, 'created_at'))
  yield* list('shared_links', pages(supabase, 'shared_positions', 'id, created_at, revoked_at', user.id, 'created_at'))
  yield* list('feedback', pages(supabase, 'feedback', 'id, created_at, message, email, page, facts, fen, screenshot, screen, browser', user.id, 'created_at'))
  yield '\n}\n'
}

const DELETE_GAMES_AT_ONCE = 40

export type DeleteOutcome = 'deleted' | 'unfinished' | 'failed'

export async function deleteAccount(admin: SupabaseClient, userId: string, deadline: number, now: () => number = Date.now): Promise<DeleteOutcome> {
  const { error: eventsError } = await admin.from('events').delete().eq('user_id', userId)
  if (eventsError && !isMissingTable(eventsError)) {
    console.error('[settings/delete] events (is migration 025 applied?):', eventsError.message)
    return 'failed'
  }
  const dropProfile = async () => (await admin.from('profiles').delete().eq('id', userId)).error
  let error = await dropProfile()
  if (error) {
    console.error('[settings/delete] in one go:', error.message)
    for (;;) {
      if (now() > deadline) return 'unfinished'
      const { data, error: readError } = await admin.from('games').select('id').eq('user_id', userId).limit(DELETE_GAMES_AT_ONCE)
      if (readError) return 'failed'
      if (!data || data.length === 0) break
      const { error: gamesError } = await admin.from('games').delete().eq('user_id', userId).in('id', data.map((g) => g.id as string))
      if (gamesError) {
        console.error('[settings/delete] games:', gamesError.message)
        return 'failed'
      }
    }
    error = await dropProfile()
    if (error) {
      console.error('[settings/delete] profile:', error.message)
      return 'failed'
    }
  }
  const { error: authError } = await admin.auth.admin.deleteUser(userId)
  if (authError && authError.status !== 404) {
    console.error('[settings/delete] login:', authError.message)
    return 'unfinished'
  }
  return 'deleted'
}
