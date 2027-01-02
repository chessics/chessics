import { pgnParses } from './standard'
import type { ChessComGame } from './chess-com'

export const LOOK_AGAIN_MS = 3 * 60_000
export const LAST_LOOK_MS = 6 * 60_000
export const STANDS_MS = 30 * 60_000
const LAST_LOOK_TIMEOUT_MS = 8_000

export function madeAt(res: Pick<Response, 'headers'>): number | null {
  const m = /(\d{2})[- ]([A-Z][a-z]{2})[- ](\d{4}) (\d{2}):(\d{2}):(\d{2}) GMT/.exec(res.headers.get('last-modified') ?? '')
  const month = m ? 'JanFebMarAprMayJunJulAugSepOctNovDec'.indexOf(m[2]) / 3 : -1
  return m && Number.isInteger(month) && month >= 0 ? Date.UTC(+m[3], month, +m[1], +m[4], +m[5], +m[6]) : null
}

const header = (pgn: string, name: string) => new RegExp(`^\\[${name} "([^"]*)"\\]`, 'm').exec(pgn)?.[1] ?? null

export const linkId = (pgn: string | null | undefined): string | null => /\[Link "[^"]*\/([0-9a-f-]{36})"\]/.exec(pgn ?? '')?.[1] ?? null
export const isLinkId = (id: string | null | undefined): boolean => /^[0-9a-f]{8}-[0-9a-f-]{27}$/.test(id ?? '')

function timeClass(control: string): string {
  if (control.includes('/')) return 'daily'
  const [base, inc = 0] = control.split('+').map(Number)
  const about = base + 40 * inc
  return about < 180 ? 'bullet' : about < 600 ? 'blitz' : 'rapid'
}

export function gameFromPgn(text: string): ChessComGame | null {
  const pgn = text.trim() + '\n'
  const get = (name: string) => header(pgn, name)
  const [white, black, control, link, result] = [get('White'), get('Black'), get('TimeControl'), get('Link'), get('Result')]
  const ended = Date.parse(`${get('EndDate')?.replace(/\./g, '-')}T${get('EndTime')}Z`)
  if (!white || !black || !control || !link || !Number.isFinite(ended) || !/^(1-0|0-1|1\/2-1\/2)$/.test(result ?? '')) return null
  const side = (username: string, elo: string, won: string) => ({
    username, rating: Number(get(elo)) || 0, result: result === won ? 'win' : result === '1/2-1/2' ? 'agreed' : 'lost',
  })
  return {
    pgn, url: link, time_control: control, time_class: timeClass(control), end_time: ended / 1000,
    white: side(white, 'WhiteElo', '1-0'), black: side(black, 'BlackElo', '0-1'),
  }
}

export interface LatestArgs {
  month: { url: string; games: ChessComGame[]; made: number | null }
  fetcher?: (url: string, init?: { signal?: AbortSignal }) => Promise<Response>
  now?: () => number
  lastLook?: () => Promise<boolean>
  signal?: AbortSignal
}

export async function withLatest({ month, fetcher = fetch, now = Date.now, lastLook, signal }: LatestArgs): Promise<{ games: ChessComGame[]; asOf: number | null }> {
  let asOf = month.made
  const old = (ms: number) => asOf === null || now() - asOf >= ms
  const games = [...month.games]
  const known = new Set(games.map((g) => linkId(g.pgn) ?? g.url))
  const add = (more: ChessComGame[], made: number | null) => {
    for (const g of more) {
      const id = linkId(g.pgn) ?? g.url
      if (known.has(id)) continue
      known.add(id)
      games.push(g)
    }
    if (made !== null) asOf = Math.max(asOf ?? 0, made)
  }
  const ask = async (url: string, read: (res: Response) => Promise<ChessComGame[]>, until?: AbortSignal) => {
    try {
      const res = await fetcher(url, until ? { signal: until } : {})
      if (res.ok) add(await read(res), madeAt(res))
    } catch (err) {
      if (signal?.aborted) throw err
    }
  }

  if (month.made === null || !old(LOOK_AGAIN_MS)) return { games, asOf }
  await ask(`${month.url}/pgn`, async (res) =>
    (await res.text()).split(/\n(?=\[Event ")/).flatMap((text) => {
      const g = gameFromPgn(text)
      return g && !known.has(linkId(g.pgn) ?? g.url) && pgnParses(g.pgn) ? [g] : []
    }), signal)

  const live = games.filter((g) => /^\d+(\+\d+)?$/.test(g.time_control) && ['blitz', 'rapid'].includes(g.time_class))
  const last = live.reduce<ChessComGame | null>((a, g) => (!a || g.end_time > a.end_time ? g : a), null)
  if (last && lastLook && old(LAST_LOOK_MS) && (await lastLook())) {
    const [base, inc = '0'] = last.time_control.split('+')
    const from = month.games.reduce((t, g) => Math.max(t, g.end_time), 0)
    await ask(
      month.url.replace(/\d{4}\/\d{2}$/, `live/${base}/${inc}`),
      async (res) => (((await res.json()) as { games?: ChessComGame[] }).games ?? []).filter((g) => g.end_time > from),
      AbortSignal.timeout(LAST_LOOK_TIMEOUT_MS),
    )
  }
  games.sort((a, b) => a.end_time - b.end_time)
  return { games, asOf }
}
