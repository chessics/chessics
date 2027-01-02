import { ask, closed, json, lines, listed, NAME, ReadError, twice, type Asking, type Site } from '@/lib/insights/read'
import { squares } from './wall'

export const KINDS = ['bullet', 'blitz', 'rapid', 'classical', 'daily', 'variant'] as const
export type Kind = typeof KINDS[number]
export interface Saved { at: number; white: boolean; result: 'won' | 'drawn' | 'lost'; kind: Kind;  board: Uint8Array; them: string; url: string | null }
export type Mark = number
export interface Progress { done: number; of: number | null }

interface Options extends Asking {
  from?: Mark
  have?: number
  onGames: (games: Saved[], pgns: string[], next: Mark, progress: Progress, without: number) => void
}

export const entry = (pgn: string) => `${pgn.trim()}\n\n\n`

interface Side { username: string; result: string }
export interface ChessComGame { url?: string; end_time: number; rules?: string; time_class?: string; pgn?: string; fen?: string; white: Side; black: Side }
export function fromChessCom(g: ChessComGame, name: string): Saved {
  const white = g.white.username.toLowerCase() === name.toLowerCase(), me = white ? g.white : g.black, them = white ? g.black : g.white
  const usual = (g.rules ?? 'chess') === 'chess' && !/\[SetUp "1"\]/.test(g.pgn ?? '')
  return {
    at: g.end_time * 1000, white, result: me.result === 'win' ? 'won' : them.result === 'win' ? 'lost' : 'drawn',
    kind: usual ? KINDS.find((k) => k === g.time_class) ?? 'variant' : 'variant',
    board: squares(g.fen ?? '', white), them: them.username, url: /^https:\/\/www\.chess\.com\//.test(g.url ?? '') ? g.url! : null,
  }
}

async function chessCom(name: string, o: Options): Promise<void> {
  const base = `https://api.chess.com/pub/player/${encodeURIComponent(name.toLowerCase())}`
  let archives: string[]
  try {
    archives = ((await json(await ask(`${base}/games/archives`, o))) as { archives?: string[] }).archives ?? []
  } catch (e) {
    throw e instanceof ReadError && e.problem === 'not_found' ? new ReadError(await closed(base, o)) : e
  }
  const months = archives.filter((u) => /^https:\/\/api\.chess\.com\/pub\/player\/[^/]+\/games\/\d{4}\/\d{2}$/.test(u)).reverse()
  let have = o.have ?? 0
  for (let m = o.from ?? 0; m < months.length; m++) {
    const all = ((await twice(async () => (await json(await ask(months[m]!, o).catch(listed))) as { games?: ChessComGame[] }, o)).games ?? []).reverse()
    const games = all.filter((g) => g.pgn?.trim())
    have += games.length
    o.onGames(games.map((g) => fromChessCom(g, name)), games.map((g) => entry(g.pgn!)), m + 1, { done: m + 1, of: months.length }, all.length - games.length)
  }
  if (!have) throw new ReadError(await closed(base, o, 'none'))
}

interface LichessSide { user?: { name?: string; id?: string }; aiLevel?: number }
export interface LichessGame { id?: string; variant?: string; speed?: string; createdAt: number; winner?: 'white' | 'black'; players: { white: LichessSide; black: LichessSide }; pgn?: string; lastFen?: string }
const LICHESS_KINDS: Record<string, Kind> = { ultraBullet: 'bullet', bullet: 'bullet', blitz: 'blitz', rapid: 'rapid', classical: 'classical', correspondence: 'daily' }
export function fromLichess(g: LichessGame, name: string): Saved {
  const white = (g.players.white.user?.id ?? g.players.white.user?.name ?? '').toLowerCase() === name.toLowerCase(), them = g.players[white ? 'black' : 'white']
  return {
    at: g.createdAt, white, result: g.winner ? ((g.winner === 'white') === white ? 'won' : 'lost') : 'drawn',
    kind: (g.variant ?? 'standard') === 'standard' ? LICHESS_KINDS[g.speed ?? ''] ?? 'variant' : 'variant',
    board: squares(g.lastFen ?? '', white), them: them.user?.name ?? (them.aiLevel ? 'the computer' : 'Anonymous'),
    url: /^\w{8}$/.test(g.id ?? '') ? `https://lichess.org/${g.id}${white ? '' : '/black'}` : null,
  }
}

async function lichess(name: string, o: Options): Promise<void> {
  const who = encodeURIComponent(name), user = `https://lichess.org/api/user/${who}`
  let have = o.have ?? 0, of: number | null = null
  try {
    const count = ((await json(await ask(user, o))) as { count?: { all?: number } }).count
    of = count?.all ?? null
  } catch (e) {
    if (!(e instanceof ReadError) || e.problem === 'not_found') throw e
  }
  for await (const some of lines(await ask(`https://lichess.org/api/games/user/${who}?pgnInJson=true&clocks=true&lastFen=true&opening=true${o.from ? `&until=${o.from}` : ''}`, o, 'application/x-ndjson'))) {
    const raw = some.filter((l) => l.trim()).map((l) => JSON.parse(l) as LichessGame)
    if (!raw.length) continue
    const games = raw.filter((g) => g.pgn?.trim())
    have += games.length
    o.onGames(games.map((g) => fromLichess(g, name)), games.map((g) => entry(g.pgn!)), raw[raw.length - 1]!.createdAt - 1, { done: have, of }, raw.length - games.length)
  }
  if (!have) throw new ReadError(await closed(user, o, 'none'))
}

export async function readAll(site: Site, name: string, options: Options): Promise<void> {
  if (!NAME.test(name)) throw new ReadError('bad_name')
  await (site === 'lichess' ? lichess(name, options) : chessCom(name, options))
}
