const KEY = 'chessics_train_answer'
const MARK = 'chessicsAnswer'

export function keepAnswer<T extends { position: { position_id: string } }>(session: string, shown: T, y = 0): void {
  try {
    sessionStorage.setItem(KEY, JSON.stringify({ session, shown, y }))
    history.replaceState({ ...history.state, [MARK]: shown.position.position_id }, '')
  } catch {  }
}

export function keptAnswer<T extends { position: { position_id: string } }>(session: string, referrer: string): { shown: T; y: number } | null {
  try {
    const kept = JSON.parse(sessionStorage.getItem(KEY) ?? 'null')
    const id = kept?.session === session && kept.shown?.position?.position_id
    if (!id) return null
    return history.state?.[MARK] === id || /\/play$/.test(new URL(referrer).pathname) ? { shown: kept.shown, y: Number(kept.y) || 0 } : null
  } catch {
    return null
  }
}

export function dropAnswer(): void {
  try { sessionStorage.removeItem(KEY) } catch {  }
}
