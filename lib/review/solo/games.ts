import { pgnHeader } from '@/lib/clock'
import { linkId, madeAt, withLatest } from '@/lib/sync/chess-com-latest'
import { mapChessComGame, analysableChessComGame, isThisMonth, openingFromEcoUrl, type ChessComGame, type SyncedGame } from '@/lib/sync/chess-com'
import { keptGame, type LichessSyncedGame } from '@/lib/sync/lichess'
import { pgnAnalysable, pgnParses } from '@/lib/sync/standard'
import type { Color, Result } from '@/lib/supabase/types'

export type Site = 'chess_com' | 'lichess'
export const SITE_NAMES: Record<Site, string> = { chess_com: 'Chess.com', lichess: 'Lichess' }

export interface SoloGame {
  site: Site | null
  id: string | null
  pgn: string
  color: Color
  player: string | null
  opponent: string
  result: Result | null
  playedAt: string | null
  timeControl: string | null
  rating: number | null
  opponentRating: number | null
  opening: string | null
}

export const MOST_GAMES = 30
const NAME = /^[A-Za-z0-9_-]{1,50}$/

export type GamesProblem = 'bad_name' | 'not_found' | 'withheld' | 'busy' | 'unreachable' | 'none'
export class GamesError extends Error {
  constructor(readonly problem: GamesProblem) { super(problem) }
}

export function gamesMessage(problem: GamesProblem, site: Site, name: string): string {
  const where = SITE_NAMES[site]
  switch (problem) {
    case 'bad_name': return 'That isn’t a username. Use only letters, numbers, “_” and “-”.'
    case 'not_found': return `${where} has no player called ${name}. Check the spelling, or switch sites.`
    case 'withheld': return `${where} isn’t sending games right now. Try again in a few minutes, or paste the game instead.`
    case 'busy': return `${where} is busy. Try again in a minute.`
    case 'none': return `${name} has no standard chess games on ${where} yet.`
    default: return `${where} didn’t answer. Try again, or paste the game instead.`
  }
}

const known = (n: number) => n > 0 ? n : null

export function fromSynced(game: SyncedGame | LichessSyncedGame, player: string): SoloGame {
  return {
    site: game.platform === 'lichess' ? 'lichess' : 'chess_com', id: game.platform_game_id, pgn: game.pgn, color: game.user_color,
    player, opponent: game.opponent_username, result: game.result, playedAt: game.played_at, timeControl: game.time_control,
    rating: known(game.user_rating_at_time), opponentRating: known(game.opponent_rating_at_time), opening: game.opening_name,
  }
}

async function ask(url: string, fetcher: typeof fetch, signal?: AbortSignal, headers?: Record<string, string>): Promise<Response> {
  let res: Response
  try {
    res = await fetcher(url, { signal, headers })
  } catch (e) {
    if ((e as Error).name === 'AbortError') throw e
    throw new GamesError('unreachable')
  }
  if (res.status === 404 || res.status === 410) throw new GamesError('not_found')
  if (res.status === 429) throw new GamesError('busy')
  if (!res.ok) throw new GamesError('unreachable')
  return res
}

async function askGames(url: string, profile: string, pause: number, ...rest: [typeof fetch, AbortSignal?, Record<string, string>?]): Promise<Response> {
  const missing = (e: unknown) => e instanceof GamesError && e.problem === 'not_found'
  try {
    return await ask(url, ...rest)
  } catch (e) {
    if (!missing(e)) throw e
    await ask(profile, rest[0], rest[1])
    await new Promise(on => setTimeout(on, pause))
    return ask(url, ...rest).catch(again => { throw missing(again) ? new GamesError('withheld') : again })
  }
}

const played = (pgn: string) => /\b1\.\s*\S+[\s\S]*?\b1?\.{0,3}\s*[a-hKQRBNO]/.test(pgn.replace(/^\[.*\]$/gm, ''))

export const isGame = (g: Pick<SoloGame, 'id' | 'pgn'>, id: string) => g.id === id || linkId(g.pgn) === id

export function keepSame(before: readonly SoloGame[], now: readonly SoloGame[]): SoloGame[] {
  return now.map(g => before.find(b => (g.id !== null && isGame(b, g.id)) || (linkId(g.pgn) !== null && linkId(b.pgn) === linkId(g.pgn))) ?? g)
}

export function ageLine(asOf: number | null, now: number): string | null {
  const minutes = asOf === null ? 0 : Math.floor((now - asOf) / 60_000)
  return minutes >= 3 && minutes < 30 ? `Chess.com last updated this list ${minutes} min ago. Newer games will appear here.` : null
}

export async function recentGames(site: Site, name: string, { fetcher = fetch, signal, game, closely = true, onAge, pause = 1000 }: {
  fetcher?: typeof fetch; signal?: AbortSignal; game?: string
  closely?: boolean
  onAge?: (asOf: number | null) => void
  pause?: number
} = {}): Promise<SoloGame[]> {
  const who = name.trim()
  if (!NAME.test(who)) throw new GamesError('bad_name')
  const out: SoloGame[] = []
  if (site === 'lichess') {
    const res = await askGames(`https://lichess.org/api/games/user/${encodeURIComponent(who)}?max=${MOST_GAMES}&pgnInJson=true&clocks=true&opening=true`, `https://lichess.org/api/user/${encodeURIComponent(who)}`, pause, fetcher, signal, { Accept: 'application/x-ndjson' })
    for (const line of (await res.text()).split('\n')) {
      const kept = line.trim() ? keptGame(line, who, 'all') : null
      if (kept && played(kept.pgn)) out.push(fromSynced(kept, who))
    }
  } else {
    const player = `https://api.chess.com/pub/player/${encodeURIComponent(who.toLowerCase())}`
    const res = await askGames(`${player}/games/archives`, player, pause, fetcher, signal)
    const months = ((await res.json()) as { archives?: string[] }).archives ?? []
    for (let i = months.length - 1, asked = 0; i >= 0 && asked < 12; i--, asked++) {
      if (game ? out.some(g => isGame(g, game)) : out.length >= MOST_GAMES) break
      const month = await askGames(months[i], player, pause, fetcher, signal)
      let games = ((await month.json()) as { games?: ChessComGame[] }).games ?? []
      if (isThisMonth(months[i], Date.now())) {
        let asOf = madeAt(month)
        if (closely) ({ games, asOf } = await withLatest({ month: { url: months[i], games, made: asOf }, fetcher: (url, init) => fetcher(url, init), signal }))
        if (i === months.length - 1) onAge?.(asOf)
      }
      for (const g of games.reverse()) if (g.pgn && analysableChessComGame(g) && played(g.pgn)) out.push(fromSynced(mapChessComGame(g, who), who))
    }
  }
  if (!out.length) throw new GamesError('none')
  const at = game ? out.findIndex(g => isGame(g, game)) : -1
  return at >= MOST_GAMES ? [...out.slice(0, MOST_GAMES - 1), out[at]] : out.slice(0, MOST_GAMES)
}

const PAGES = new Set(['analysis', 'training', 'practice', 'streamer', 'variants', 'features', 'insights', 'patreons'])

export function lichessLink(text: string): { id: string; color: Color } | null {
  const m = /^(?:https?:\/\/)?(?:[a-z]{2}\.)?lichess\.org\/([A-Za-z0-9]{8})(?:[A-Za-z0-9]{4})?(?:\/(white|black))?\/?(?:[?#].*)?$/.exec(text.trim())
  return m && !PAGES.has(m[1]) ? { id: m[1], color: (m[2] as Color) ?? 'white' } : null
}

export async function lichessGame(id: string, { fetcher = fetch, signal }: { fetcher?: typeof fetch; signal?: AbortSignal } = {}): Promise<string> {
  return (await ask(`https://lichess.org/game/export/${encodeURIComponent(id)}?clocks=true&opening=true`, fetcher, signal)).text()
}

const value = (pgn: string, name: string) => {
  const v = pgnHeader(pgn, name)
  return v && !/^[?*.\-\s]*$/.test(v) ? v : null
}
const number = (v: string | null) => v && /^\d{2,4}$/.test(v) ? Number(v) : null

export function pastedPlayers(pgn: string): Record<Color, string | null> {
  return { white: value(pgn, 'White'), black: value(pgn, 'Black') }
}

export type PasteProblem = 'empty' | 'chess_com_link' | 'variant' | 'unreadable'
export const PASTE_MESSAGES: Record<PasteProblem, string> = {
  empty: 'Paste a game first.',
  chess_com_link: 'Chess.com links can’t be opened from here. Enter your username instead, or paste the PGN.',
  variant: 'Only standard chess can be reviewed, played from the starting position.',
  unreadable: 'That isn’t a complete PGN. Copy the whole game, moves included, and paste it again.',
}

export function checkPaste(text: string): PasteProblem | null {
  const pgn = text.trim()
  if (!pgn) return 'empty'
  if (/^(?:https?:\/\/)?(?:www\.)?chess\.com\//i.test(pgn)) return 'chess_com_link'
  if (!pgnAnalysable(pgn)) return 'variant'
  return pgnParses(pgn) && played(pgn) ? null : 'unreadable'
}

export function fromPgn(pgn: string, color: Color, from: { site: Site; id: string } | null = null): SoloGame {
  const players = pastedPlayers(pgn)
  const other = color === 'white' ? 'black' : 'white'
  const score = pgnHeader(pgn, 'Result') ?? pgn.trim().match(/(1-0|0-1|1\/2-1\/2)$/)?.[1] ?? null
  const date = (value(pgn, 'UTCDate') ?? value(pgn, 'Date'))?.replace(/\./g, '-') ?? null
  const cap = (c: Color) => c === 'white' ? 'White' : 'Black'
  return {
    site: from?.site ?? null, id: from?.id ?? null, pgn, color, player: players[color], opponent: players[other] ?? cap(other),
    result: score === '1/2-1/2' ? 'draw' : score === '1-0' ? (color === 'white' ? 'win' : 'loss') : score === '0-1' ? (color === 'black' ? 'win' : 'loss') : null,
    playedAt: date && /^\d{4}-\d{2}-\d{2}$/.test(date) ? `${date}T12:00:00Z` : null, timeControl: value(pgn, 'TimeControl'),
    rating: number(value(pgn, `${cap(color)}Elo`)), opponentRating: number(value(pgn, `${cap(other)}Elo`)),
    opening: value(pgn, 'Opening') ?? openingFromEcoUrl(value(pgn, 'ECOUrl')),
  }
}
