import { pgnAnalysable } from './standard'
import { madeAt, withLatest } from './chess-com-latest'
import { notFound } from './not-found'
export { pgnAnalysable, setUpFromPosition } from './standard'

export interface ChessComGame {
  pgn: string
  time_control: string
  time_class: string
  end_time: number
  white: { username: string; rating: number; result: string }
  black: { username: string; rating: number; result: string }
  url: string
  rules?: string
}

export function analysableChessComGame(game: Pick<ChessComGame, 'rules' | 'pgn'>): boolean {
  if (game.rules !== undefined && game.rules !== 'chess') return false
  return pgnAnalysable(game.pgn)
}

export type TimeControlFilter = 'rapid_blitz' | 'all'

const KEPT_TIME_CLASSES = new Set(['rapid', 'blitz'])

export type WindowFilter = TimeControlFilter | 'live'
const LIVE_TIME_CLASSES = new Set(['bullet', 'blitz', 'rapid'])

export function keepsTimeClass(filter: WindowFilter, timeClass: string): boolean {
  if (filter === 'rapid_blitz') return KEPT_TIME_CLASSES.has(timeClass)
  if (filter === 'live') return LIVE_TIME_CLASSES.has(timeClass)
  return true
}

export function openingFromEcoUrl(url: string | null): string | null {
  if (!url) return null
  const slug = url.split('/').filter(Boolean).pop() ?? ''
  if (!/^[A-Za-z]/.test(slug) || /^openings$/i.test(slug)) return null
  const words: string[] = []
  for (const part of slug.split('-')) {
    if (!part || /^\d/.test(part)) break
    const [word, moves] = part.split('...', 2)
    if (word) words.push(word)
    if (moves !== undefined) break
  }
  while (/^(?:with|and)$/i.test(words[words.length - 1] ?? '')) words.pop()
  if (words.length === 0) return null
  return words
    .map((w, i) => (i < words.length - 1 && /^(Queens|Kings|Bishops)$/.test(w) ? `${w.slice(0, -1)}'s` : w))
    .join(' ')
}

export interface SyncedGame {
  pgn: string
  platform: 'chess_com'
  platform_game_id: string
  played_at: string
  time_control: string
  user_color: 'white' | 'black'
  opponent_username: string
  result: 'win' | 'loss' | 'draw'
  user_rating_at_time: number
  opponent_rating_at_time: number
  opening_name: string | null
  opening_eco: string | null
}

const CHESS_COM_BASE = 'https://api.chess.com/pub/player'
const REQUEST_HEADERS = { 'User-Agent': 'Chessics/1.0' }

const politeFetch = (url: string, init: { signal?: AbortSignal } = {}) => fetch(url, { ...init, headers: REQUEST_HEADERS })

async function fetchWithRetry(url: string, retries = 3): Promise<Response> {
  const delays = [1000, 2000, 4000]
  let lastError: Error | null = null

  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const res = await fetch(url, { headers: REQUEST_HEADERS })
      if (res.status === 404 || res.status === 429) {
        return res
      }
      if (!res.ok) {
        throw new Error(`HTTP ${res.status} for ${url}`)
      }
      return res
    } catch (err) {
      lastError = err instanceof Error ? err : new Error(String(err))
      if (attempt < retries) {
        await new Promise((r) => setTimeout(r, delays[attempt]))
      }
    }
  }

  throw lastError ?? new Error(`Failed to fetch ${url}`)
}

export function extractPgnHeader(pgn: string, key: string): string | null {
  const match = pgn.match(new RegExp(`\\[${key} "(.+?)"\\]`))
  return match ? match[1] : null
}

function determineResult(
  game: ChessComGame,
  userColor: 'white' | 'black'
): 'win' | 'loss' | 'draw' {
  const userSide = userColor === 'white' ? game.white : game.black
  const opponentSide = userColor === 'white' ? game.black : game.white

  if (userSide.result === 'win') return 'win'
  if (opponentSide.result === 'win') return 'loss'
  return 'draw'
}

export function mapChessComGame(game: ChessComGame, username: string): SyncedGame {
  const lowerUsername = username.toLowerCase()
  const userColor: 'white' | 'black' =
    game.white.username.toLowerCase() === lowerUsername ? 'white' : 'black'

  const userSide = userColor === 'white' ? game.white : game.black
  const opponentSide = userColor === 'white' ? game.black : game.white

  const urlParts = game.url.split('/')
  const platform_game_id = urlParts[urlParts.length - 1]

  return {
    pgn: game.pgn,
    platform: 'chess_com',
    platform_game_id,
    played_at: new Date(game.end_time * 1000).toISOString(),
    time_control: game.time_control,
    user_color: userColor,
    opponent_username: opponentSide.username,
    result: determineResult(game, userColor),
    user_rating_at_time: userSide.rating,
    opponent_rating_at_time: opponentSide.rating,
    opening_name: extractPgnHeader(game.pgn, 'Opening') ?? openingFromEcoUrl(extractPgnHeader(game.pgn, 'ECOUrl')),
    opening_eco: extractPgnHeader(game.pgn, 'ECO'),
  }
}

export const CHESS_COM_WALK_BUDGET_MS = 18_000

export async function fetchChessComGames(
  username: string,
  batchSize: number,
  timeControlFilter: TimeControlFilter = 'rapid_blitz',
  { budgetMs = CHESS_COM_WALK_BUDGET_MS, now = Date.now }: { budgetMs?: number; now?: () => number } = {}
): Promise<SyncedGame[]> {
  const startedAt = now()
  const list = () => fetchWithRetry(`${CHESS_COM_BASE}/${encodeURIComponent(username)}/games/archives`)
  let archivesRes = await list()
  if (archivesRes.status === 404) archivesRes = await notFound('chess_com', username, list)
  if (archivesRes.status === 429) {
    const err = new Error('Rate limited, try again shortly') as Error & { status: number }
    err.status = 429
    throw err
  }

  const archivesData = (await archivesRes.json()) as { archives: string[] }
  const archives = archivesData.archives ?? []

  const collectedGames: SyncedGame[] = []

  for (let i = archives.length - 1; i >= 0 && collectedGames.length < batchSize; i--) {
    if (now() - startedAt > budgetMs) {
      if (collectedGames.length === 0) {
        const err = new Error('No rapid or blitz games in recent months') as Error & { status: number; code: string }
        err.status = 422
        err.code = 'no_recent_rapid_blitz_games'
        throw err
      }
      break
    }
    const monthUrl = archives[i]
    const monthRes = await fetchWithRetry(monthUrl)

    if (!monthRes.ok) continue

    const monthData = (await monthRes.json()) as { games: ChessComGame[] }
    const monthGames = (isThisMonth(monthUrl, now())
      ? (await withLatest({ month: { url: monthUrl, games: monthData.games ?? [], made: madeAt(monthRes) }, fetcher: politeFetch, now })).games
      : monthData.games ?? []
    ).reverse()

    for (const game of monthGames) {
      if (collectedGames.length >= batchSize) break
      if (timeControlFilter === 'rapid_blitz' && !KEPT_TIME_CLASSES.has(game.time_class)) continue
      if (!analysableChessComGame(game)) continue
      collectedGames.push(mapChessComGame(game, username))
    }
  }

  return collectedGames.slice(0, batchSize)
}

export interface FetchWindow {
  after: number | null
  before: number | null
  order: 'asc' | 'desc'
  max: number
  deadline: number
  filter: WindowFilter
  closely?: { lastLook: () => Promise<boolean> }
}

export interface WindowResult<G> {
  games: G[]
  complete: boolean
  unanswered?: boolean
  asOf?: number | null
}

export type OnBatch<G> = (games: G[]) => Promise<void>

const DAY_MS = 86_400_000

export function archiveMonth(url: string): [number, number] | null {
  const m = /\/(\d{4})\/(\d{2})\/?$/.exec(url)
  if (!m) return null
  const y = Number(m[1])
  const mo = Number(m[2]) - 1
  return [Date.UTC(y, mo, 1), Date.UTC(y, mo + 1, 1)]
}

export function isThisMonth(url: string, now: number): boolean {
  const span = archiveMonth(url)
  return span !== null && now >= span[0] && now < span[1] + DAY_MS / 2
}

export const RECENT_WINDOW_MS = 40 * DAY_MS

export function monthUrls(username: string, from: number, to: number): string[] {
  const urls: string[] = []
  const d = new Date(from)
  for (let t = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1); t <= to; ) {
    const m = new Date(t)
    const month = String(m.getUTCMonth() + 1).padStart(2, '0')
    urls.push(`${CHESS_COM_BASE}/${encodeURIComponent(username)}/games/${m.getUTCFullYear()}/${month}`)
    t = Date.UTC(m.getUTCFullYear(), m.getUTCMonth() + 1, 1)
  }
  return urls
}

export async function fetchChessComWindow(
  username: string,
  w: FetchWindow,
  { now = Date.now, onBatch }: { now?: () => number; onBatch?: OnBatch<SyncedGame> } = {}
): Promise<WindowResult<SyncedGame>> {
  let archives: string[]
  const named = w.order === 'asc' && w.after !== null && now() - w.after < RECENT_WINDOW_MS
  if (named) {
    archives = monthUrls(username, (w.after as number) - DAY_MS, now())
  } else {
    const list = () => fetchWithRetry(`${CHESS_COM_BASE}/${encodeURIComponent(username)}/games/archives`)
    let archivesRes = await list()
    if (archivesRes.status === 404) archivesRes = await notFound('chess_com', username, list)
    if (archivesRes.status === 429) {
      throw Object.assign(new Error('Rate limited, try again shortly'), { status: 429 })
    }
    archives = ((await archivesRes.json()) as { archives?: string[] }).archives ?? []
  }

  const months = archives
    .map((url) => ({ url, span: archiveMonth(url) }))
    .filter((m): m is { url: string; span: [number, number] } => m.span !== null)
    .filter(({ span: [start, end] }) => (w.after === null || end + DAY_MS > w.after) && (w.before === null || start - DAY_MS < w.before))
    .sort((a, b) => (w.order === 'asc' ? a.span[0] - b.span[0] : b.span[0] - a.span[0]))

  const games: SyncedGame[] = []
  let files = 0
  let asOf: number | null = null
  for (const { url } of months) {
    if (now() > w.deadline) return { games, complete: false }
    let res: Response
    try {
      res = await fetchWithRetry(url)
    } catch {
      return { games, complete: false, unanswered: true }
    }
    if (res.status === 404) continue
    if (!res.ok) return { games, complete: false, unanswered: true }
    files++
    let monthGames = ((await res.json()) as { games?: ChessComGame[] }).games ?? []
    if (isThisMonth(url, now())) {
      let made = madeAt(res)
      if (w.closely && w.before === null && now() < w.deadline) {
        ;({ games: monthGames, asOf: made } = await withLatest({ month: { url, games: monthGames, made }, fetcher: politeFetch, now, lastLook: w.closely.lastLook }))
      }
      if (made !== null) asOf = Math.max(asOf ?? 0, made)
    }
    const inWindow = monthGames
      .filter((g) => (w.after === null || g.end_time * 1000 > w.after) && (w.before === null || g.end_time * 1000 < w.before))
      .filter((g) => keepsTimeClass(w.filter, g.time_class))
      .filter((g) => analysableChessComGame(g))
      .sort((a, b) => (w.order === 'asc' ? a.end_time - b.end_time : b.end_time - a.end_time))
    const fits = inWindow.slice(0, w.max - games.length).map((g) => mapChessComGame(g, username))
    games.push(...fits)
    if (fits.length > 0) await onBatch?.(fits)
    if (fits.length < inWindow.length) return { games, complete: false, asOf }
  }
  if (named && months.length > 0 && files === 0) {
    await notFound('chess_com', username, () => fetchWithRetry(months[months.length - 1].url))
    return { games, complete: false, unanswered: true }
  }
  return { games, complete: true, asOf }
}
