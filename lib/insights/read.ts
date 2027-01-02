import { openingFamily } from '@/lib/games/player-lookup'
import { openingFromEcoUrl } from '@/lib/sync/chess-com'
import { length, type End, type Game, type Speed } from './count'

export type Site = 'chess.com' | 'lichess'
export const SITE_NAMES: Record<Site, string> = { 'chess.com': 'Chess.com', lichess: 'Lichess' }
export const MOST: Record<Site, number> = { 'chess.com': 2000, lichess: 500 }
export const MONTHS = 36

export type Problem = 'bad_name' | 'not_found' | 'withheld' | 'closed' | 'none' | 'variants' | 'busy' | 'unreachable'
export class ReadError extends Error {
  constructor(readonly problem: Problem) { super(problem) }
}
export type Mark = number

export interface Asking {
  fetcher?: typeof fetch
  signal?: AbortSignal
  pause?: number
}
interface Options extends Asking {
  have?: number
  from?: Mark
  before?: number
  helping?: number
  onGames: (games: Game[], next: Mark) => void
}
export interface Done {
  more: boolean
}

export async function ask(url: string, { fetcher = fetch, signal }: Asking, accept?: string): Promise<Response> {
  let res: Response
  try {
    res = await fetcher(url, { signal, referrerPolicy: 'no-referrer', ...(accept ? { headers: { Accept: accept } } : {}) })
  } catch (e) {
    if ((e as Error).name === 'AbortError') throw e
    throw new ReadError('unreachable')
  }
  if (res.status === 404 || res.status === 410) throw new ReadError('not_found')
  if (res.status === 429) throw new ReadError('busy')
  if (!res.ok) throw new ReadError('unreachable')
  return res
}

interface Side { username: string; rating?: number; result: string }
interface ChessComGame { end_time: number; rated?: boolean; rules?: string; time_class?: string; pgn?: string; white: Side; black: Side }
const CHESS_COM_ENDS: Record<string, End> = { checkmated: 'mate', resigned: 'resign', timeout: 'time' }

const CHESS_COM_SPEEDS: Record<string, Speed> = { bullet: 'bullet', blitz: 'blitz', rapid: 'rapid' }

const tag = (pgn: string, key: string) => new RegExp(`\\[${key} "([^"]*)"\\]`).exec(pgn)?.[1] ?? null

export function fromChessCom(g: ChessComGame, name: string): Game | null {
  if (g.rated === false || g.time_class === 'daily' || (g.rules !== undefined && g.rules !== 'chess')) return null
  const white = g.white.username.toLowerCase() === name.toLowerCase(), me = white ? g.white : g.black, them = white ? g.black : g.white
  const result = me.result === 'win' ? 'won' : them.result === 'win' ? 'lost' : 'drawn'
  const pgn = g.pgn ?? '', day = tag(pgn, 'UTCDate'), time = tag(pgn, 'UTCTime')
  const started = day && time ? Date.parse(`${day.replace(/\./g, '-')}T${time}Z`) : NaN
  return {
    at: Number.isNaN(started) ? g.end_time * 1000 : started, result, white,
    took: Number.isNaN(started) ? null : length(started, g.end_time * 1000),
    gap: me.rating && them.rating ? them.rating - me.rating : null,
    end: CHESS_COM_ENDS[(result === 'won' ? them : me).result] ?? 'other',
    opening: openingFamily(openingFromEcoUrl(tag(pgn, 'ECOUrl'))),
    speed: CHESS_COM_SPEEDS[g.time_class ?? ''] ?? null,
  }
}

async function chessCom(name: string, o: Options): Promise<Done> {
  const base = `https://api.chess.com/pub/player/${encodeURIComponent(name.toLowerCase())}`
  const archives = ((await (await askGames(`${base}/games/archives`, base, o)).json()) as { archives?: string[] }).archives ?? []
  const months = archives.filter((u) => /^https:\/\/api\.chess\.com\/pub\/player\/[^/]+\/games\/\d{4}\/\d{2}$/.test(u)).reverse()
  const helping = o.helping ?? 1, most = MOST['chess.com'] * helping, last = Math.min(months.length, MONTHS * helping)
  let have = o.have ?? 0, others = 0
  for (let m = o.from ?? 0; m < last; m++) {
    const games = (await twice(async () => (await json(await ask(months[m]!, o).catch(listed))) as { games?: ChessComGame[] }, o)).games ?? []
    const kept = games.reverse().flatMap((g) => { const k = fromChessCom(g, name); if (!k) others++; return k && k.at < (o.before ?? Infinity) ? [k] : [] })
    const room = most - have, part = kept.slice(0, room)
    have += part.length
    o.onGames(part, kept.length > room ? m : m + 1)
    if (have >= most) return { more: kept.length > room || m + 1 < months.length }
  }
  if (!have) throw new ReadError(others ? 'variants' : await closed(base, o, 'none'))
  return { more: months.length > last }
}

export async function closed(base: string, o: Asking, or?: Problem): Promise<Problem> {
  try {
    const p = (await (await ask(base, o)).json()) as { status?: string; disabled?: boolean }
    return p.disabled || p.status?.startsWith('closed') ? 'closed' : 'none'
  } catch (e) {
    if ((e as Error).name === 'AbortError') throw e
    return or ?? (e instanceof ReadError ? e.problem : 'unreachable')
  }
}

export async function askGames(url: string, profile: string, o: Asking, accept?: string): Promise<Response> {
  try { return await ask(url, o, accept) } catch (e) {
    if (!(e instanceof ReadError) || e.problem !== 'not_found') throw e
    const problem = await closed(profile, o)
    if (problem !== 'none') throw new ReadError(problem)
    await new Promise((on) => setTimeout(on, o.pause ?? 1000))
    o.signal?.throwIfAborted()
    return ask(url, o, accept).catch((again) => { throw again instanceof ReadError && again.problem === 'not_found' ? new ReadError('withheld') : again })
  }
}

export async function twice<T>(get: () => Promise<T>, { signal, pause = 1000 }: Asking): Promise<T> {
  try { return await get() } catch (e) {
    if (!(e instanceof ReadError) || e.problem !== 'unreachable') throw e
    await new Promise((on) => setTimeout(on, pause))
    signal?.throwIfAborted()
    return get()
  }
}

export const listed = (e: unknown): never => { throw e instanceof ReadError && e.problem === 'not_found' ? new ReadError('unreachable') : e }

export async function json(res: Response): Promise<unknown> {
  try { return await res.json() } catch (e) {
    if ((e as Error).name === 'AbortError') throw e
    throw new ReadError('unreachable')
  }
}

interface LichessSide { user?: { name?: string; id?: string }; rating?: number }
interface LichessGame { rated?: boolean; variant?: string; speed?: string; createdAt: number; lastMoveAt?: number; status?: string; winner?: 'white' | 'black'; players: { white: LichessSide; black: LichessSide }; opening?: { name?: string } }
const LICHESS_ENDS: Record<string, End> = { mate: 'mate', resign: 'resign', outoftime: 'time' }
const LICHESS_SPEEDS: Record<string, Speed> = { ultraBullet: 'bullet', bullet: 'bullet', blitz: 'blitz', rapid: 'rapid', classical: 'classical' }

export function fromLichess(g: LichessGame, name: string): Game | null {
  if (g.rated === false || g.speed === 'correspondence' || (g.variant !== undefined && g.variant !== 'standard') || g.status === 'aborted') return null
  const white = (g.players.white.user?.id ?? g.players.white.user?.name ?? '').toLowerCase() === name.toLowerCase()
  const me = g.players[white ? 'white' : 'black'], them = g.players[white ? 'black' : 'white']
  return {
    at: g.createdAt, white,
    took: g.lastMoveAt ? length(g.createdAt, g.lastMoveAt) : null,
    result: g.winner ? ((g.winner === 'white') === white ? 'won' : 'lost') : 'drawn',
    gap: me.rating && them.rating ? them.rating - me.rating : null,
    end: LICHESS_ENDS[g.status ?? ''] ?? 'other',
    opening: openingFamily(g.opening?.name ?? null),
    speed: LICHESS_SPEEDS[g.speed ?? ''] ?? null,
  }
}

export async function* lines(res: Response): AsyncGenerator<string[]> {
  if (!res.body) { yield (await res.text()).split('\n'); return }
  const reader = res.body.getReader(), text = new TextDecoder()
  let rest = ''
  for (;;) {
    let part: ReadableStreamReadResult<Uint8Array>
    try { part = await reader.read() } catch (e) {
      if ((e as Error).name === 'AbortError') throw e
      throw new ReadError('unreachable')
    }
    const now = (rest + text.decode(part.value, { stream: !part.done })).split('\n')
    rest = part.done ? '' : now.pop()!
    yield now
    if (part.done) return
  }
}

async function lichess(name: string, o: Options): Promise<Done> {
  const have = o.have ?? 0, room = MOST.lichess * (o.helping ?? 1) - have, who = encodeURIComponent(name)
  const query = `max=${room}&rated=true&moves=false&opening=true&perfType=ultraBullet,bullet,blitz,rapid,classical${o.from ? `&until=${o.from}` : ''}`
  let sent = 0, kept = 0
  const user = `https://lichess.org/api/user/${who}`
  for await (const some of lines(await askGames(`https://lichess.org/api/games/user/${who}?${query}`, user, o, 'application/x-ndjson'))) {
    const raw = some.filter((l) => l.trim()).map((l) => JSON.parse(l) as LichessGame)
    if (!raw.length) continue
    const games = raw.flatMap((g) => { const k = fromLichess(g, name); return k ? [k] : [] })
    sent += raw.length
    kept += games.length
    o.onGames(games, raw[raw.length - 1]!.createdAt - 1)
  }
  if (!have && !kept) throw new ReadError(await closed(user, o, 'none'))
  return { more: sent >= room }
}

export const NAME = /^[A-Za-z0-9_-]{2,30}$/
export async function readGames(site: Site, name: string, options: Options): Promise<Done> {
  if (!NAME.test(name)) throw new ReadError('bad_name')
  return site === 'lichess' ? lichess(name, options) : chessCom(name, options)
}
