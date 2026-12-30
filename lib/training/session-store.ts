export const SESSION_KEY = 'chessics_train_session'

export function sessionKey(report: string | null = null): string {
  return report ? `${SESSION_KEY}:${report}` : SESSION_KEY
}

export interface StoredSession {
  id: string
  startedAt: number
  answered: boolean
}

export type SessionStore = Pick<Storage, 'getItem' | 'setItem'>

function save(store: SessionStore | null, s: StoredSession, report: string | null): void {
  try {
    store?.setItem(sessionKey(report), JSON.stringify(s))
  } catch {
  }
}

export function newSession(store: SessionStore | null, now: number, uuid: () => string, report: string | null = null): StoredSession {
  const s = { id: uuid(), startedAt: now, answered: false }
  save(store, s, report)
  return s
}

export function loadSession(store: SessionStore | null, now: number, uuid: () => string, report: string | null = null): StoredSession {
  try {
    const raw = store?.getItem(sessionKey(report))
    if (raw) {
      const s = JSON.parse(raw) as Partial<StoredSession>
      if (typeof s.id === 'string' && s.id && typeof s.startedAt === 'number') {
        return { id: s.id, startedAt: s.startedAt, answered: s.answered === true }
      }
    }
  } catch {
  }
  return newSession(store, now, uuid, report)
}

export function markAnswered(store: SessionStore | null, s: StoredSession, report: string | null = null): StoredSession {
  if (s.answered) return s
  const next = { ...s, answered: true }
  save(store, next, report)
  return next
}
