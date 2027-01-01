import { uuid } from '@/lib/uuid'

export type Platform = 'chess.com' | 'lichess'

export const MANY_PATH = '/analyze-chess-games'

export interface ChessicsSession {
  username: string
  platform: Platform
  batchSize?: number
  calibrationLevel?: number
  timeControlFilter?: 'rapid_blitz' | 'all'
  sessionToken?: string
  jobId?: string
  authed?: boolean
  from?: typeof MANY_PATH
}

export const STORAGE_MESSAGE = 'Allow browser storage to start your analysis.'

export function saveGuestSession(username: string, platform: Platform, from?: ChessicsSession['from']): boolean {
  let savedFilter: ChessicsSession['timeControlFilter']
  try {
    const prev = localStorage.getItem('chessics_session')
    if (prev) savedFilter = (JSON.parse(prev) as ChessicsSession).timeControlFilter
  } catch {  }
  const session: ChessicsSession = {
    username: username.trim(),
    platform,
    batchSize: 10,
    timeControlFilter: savedFilter ?? 'rapid_blitz',
    sessionToken: uuid(),
    ...(from ? { from } : {}),
  }
  try {
    localStorage.setItem('chessics_session', JSON.stringify(session))
  } catch {
    return false
  }
  return true
}

export function failedHref(href: string): string {
  try {
    const saved = JSON.parse(localStorage.getItem('chessics_session') ?? 'null') as ChessicsSession | null
    return saved?.from === MANY_PATH && href.startsWith('/?') ? MANY_PATH + href.slice(1) : href
  } catch {
    return href
  }
}
