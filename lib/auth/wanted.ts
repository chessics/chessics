const KEY = 'chessics_wanted'

export const MORE_GAMES = '/analyze'

export type Wish = { gameId: string; ply: number | null; drew?: string } | typeof MORE_GAMES | null

export const drawnMove = (value: unknown): string | null => (typeof value === 'string' && /^[a-h][1-8][a-h][1-8]q?$/.test(value) ? value : null)

interface Wanted {
  gameId: string
  ply: number | null
  drew?: string
  href?: string
}

const read = (): Wanted | null => {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<Wanted> | null
    return raw && typeof raw.gameId === 'string' ? { gameId: raw.gameId, ply: Number.isInteger(raw.ply) ? raw.ply! : null, ...(drawnMove(raw.drew) ? { drew: raw.drew } : {}), ...(typeof raw.href === 'string' ? { href: raw.href } : {}) } : null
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

export async function settleWanted(res: Response) {
  const wanted = read()
  if (!wanted) return
  try {
    const { gameIds } = (await res.json()) as { gameIds?: Record<string, unknown> }
    const id = gameIds?.[wanted.gameId]
    if (typeof id !== 'string') return want(null)
    localStorage.setItem(KEY, JSON.stringify({ ...wanted, href: `/games/${encodeURIComponent(id)}/review${wanted.ply === null ? '' : `?chain=${wanted.ply}${wanted.drew ? `&drew=${wanted.drew}` : ''}`}` }))
  } catch {
    want(null)
  }
}

export function takeWanted(): string | null {
  let raw: string | null = null
  try { raw = localStorage.getItem(KEY) } catch {  }
  if (raw === JSON.stringify(MORE_GAMES)) {
    want(null)
    return MORE_GAMES
  }
  const href = read()?.href ?? null
  want(null)
  return href && /^\/games\/[^/?#]+\/review(\?chain=\d+(&drew=[a-h][1-8][a-h][1-8]q?)?)?$/.test(href) ? href : null
}
