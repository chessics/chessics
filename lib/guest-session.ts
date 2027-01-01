import { uuid } from '@/lib/uuid'

export type Platform = 'chess.com' | 'lichess'

export interface ChessicsSession {
  username: string
  platform: Platform
  batchSize?: number
  calibrationLevel?: number
  timeControlFilter?: 'rapid_blitz' | 'all'
  sessionToken?: string
  jobId?: string
  authed?: boolean
}

export const STORAGE_MESSAGE = 'Allow browser storage to start your analysis.'

export function saveGuestSession(username: string, platform: Platform): boolean {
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
  }
  try {
    localStorage.setItem('chessics_session', JSON.stringify(session))
  } catch {
    return false
  }
  return true
}
