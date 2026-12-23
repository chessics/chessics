export const SUPABASE_MAX_ROWS = 1000

export const MAX_IDS_PER_REQUEST = 100

export function gamesByPliesQueries(
  gameIds: readonly string[],
  plies: readonly number[],
  cap: number = SUPABASE_MAX_ROWS
): { gameIds: string[]; plies: number[] }[] {
  if (plies.length === 0) return []
  const perRequest = Math.max(1, Math.min(MAX_IDS_PER_REQUEST, Math.floor(cap / plies.length)))
  const out: { gameIds: string[]; plies: number[] }[] = []
  for (let i = 0; i < gameIds.length; i += perRequest) {
    out.push({ gameIds: gameIds.slice(i, i + perRequest), plies: [...plies] })
  }
  return out
}

const PAIRED_GAMES = 10

export function gamePlyQueries(
  pairs: readonly { gameId: string; ply: number }[],
  cap: number = SUPABASE_MAX_ROWS
): { gameIds: string[]; plies: number[] }[] {
  const byGame = new Map<string, Set<number>>()
  for (const p of pairs) byGame.set(p.gameId, (byGame.get(p.gameId) ?? new Set<number>()).add(p.ply))
  const games = Array.from(byGame.keys())
  const out: { gameIds: string[]; plies: number[] }[] = []
  for (let i = 0; i < games.length; i += PAIRED_GAMES) {
    const some = games.slice(i, i + PAIRED_GAMES)
    const plies = Array.from(new Set(some.flatMap((g) => Array.from(byGame.get(g)!)))).sort((a, b) => a - b)
    out.push(...gamesByPliesQueries(some, plies, cap))
  }
  return out
}

export async function allRows<T>(
  page: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>,
  pageSize: number = SUPABASE_MAX_ROWS,
  maxPages = 50,
  expectedRows = 0
): Promise<{ data: T[]; error: { message: string } | null }> {
  const data: T[] = []
  const read = (i: number) => page(i * pageSize, (i + 1) * pageSize - 1)
  const together = Math.min(maxPages, Math.max(1, Math.ceil(expectedRows / pageSize)))
  const first = await Promise.all(Array.from({ length: together }, (_, i) => read(i)))
  for (let i = 0; i < maxPages; i++) {
    const { data: rows, error } = i < together ? first[i] : await read(i)
    if (error) return { data, error }
    for (const row of rows ?? []) data.push(row)
    if (!rows || rows.length < pageSize) break
  }
  return { data, error: null }
}
