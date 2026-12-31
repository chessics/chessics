const KEY = 'chessics_wanted'

export type Wish = { gameId: string; ply: number | null; drew?: string } | null

export const drawnMove = (value: unknown): string | null => (typeof value === 'string' && /^[a-h][1-8][a-h][1-8]q?$/.test(value) ? value : null)

export const boardKey = (value: unknown): string | null => (typeof value === 'string' && /^[\w-]+:\d+$/.test(value) ? value : null)

let made: string | null = null

const read = (): Wish => {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? 'null') as { gameId?: unknown; ply?: unknown; drew?: unknown } | null
    const drew = drawnMove(raw?.drew)
    return raw && typeof raw.gameId === 'string' ? { gameId: raw.gameId, ply: Number.isInteger(raw.ply) ? (raw.ply as number) : null, ...(drew ? { drew } : {}) } : null
  } catch {
    return null
  }
}

export function want(wanted: Wish) {
  try {
    if (wanted) localStorage.setItem(KEY, JSON.stringify(wanted))
    else localStorage.removeItem(KEY)
  } catch {  }
}

export const forgetMade = () => { made = null }

export async function settleWanted(res: Response) {
  try {
    const { reportId, gameIds } = (await res.json()) as { reportId?: unknown; gameIds?: Record<string, unknown> }
    if (typeof reportId !== 'string' || !/^[\w-]+$/.test(reportId)) return
    const wanted = read()
    const key = wanted && wanted.ply !== null ? boardKey(`${gameIds?.[wanted.gameId]}:${wanted.ply}`) : null
    const there = key && gameIds?.[wanted!.gameId]
    made = there && wanted!.drew ? `/games/${there}/review?chain=${wanted!.ply}&drew=${wanted!.drew}`
      : `/workbench/batch/${reportId}${there ? `?board=${key}` : ''}`
  } catch {  }
}

export function takeWanted(): string | null {
  const href = made
  made = null
  want(null)
  return href
}
