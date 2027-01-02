import type { TimeControlFilter } from '@/lib/sync/chess-com'
import { fetchOlder, importAccountPlatform, ImportWriteError, reportGames, type AccountImportArgs, type ReportGame } from './account'

export interface LibraryBatch {
  games: ReportGame[]
  cut: boolean
  fetchError: (Error & { status?: number; code?: string }) | null
}

export async function batchFromLibrary(
  a: AccountImportArgs & { batchSize: number; filter: TimeControlFilter; older?: boolean }
): Promise<LibraryBatch> {
  let cut = false
  let fetchError: LibraryBatch['fetchError'] = null
  const fetchFailed = (err: unknown) => {
    if (err instanceof ImportWriteError) throw err
    fetchError ??= err as LibraryBatch['fetchError']
  }

  try {
    cut = (await importAccountPlatform({ ...a, closely: true })).cut
  } catch (err) {
    fetchFailed(err)
  }

  let games = await reportGames(a)
  if (games.length < a.batchSize && !fetchError) {
    try {
      const older = await fetchOlder({ ...a, needed: a.batchSize - games.length, filter: a.filter })
      if (!older.complete) cut = true
      if (older.inserted > 0) games = await reportGames(a)
    } catch (err) {
      fetchFailed(err)
    }
  }
  return { games, cut, fetchError }
}
