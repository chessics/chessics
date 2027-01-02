import type { MoveAnswerBody } from './move'

export type AskFailure = 'unavailable' | 'busy' | 'signed_out' | 'gone'
export type AskResult = { ok: true; answer: MoveAnswerBody } | { ok: false; why: AskFailure }

export const ASK_TIMEOUT_MS = 20_000
export const ASK_AGAIN_MS = 800

const WHY: Record<number, AskFailure> = { 401: 'signed_out', 404: 'gone', 429: 'busy' }

const pause = (ms: number, signal: AbortSignal) => new Promise<void>(done => {
  if (signal.aborted) { done(); return }
  const t = setTimeout(done, ms)
  signal.addEventListener('abort', () => { clearTimeout(t); done() }, { once: true })
})

export async function askMove(url: string, body: unknown, signal: AbortSignal, doFetch: typeof fetch = fetch): Promise<AskResult | null> {
  for (let attempt = 1; ; attempt++) {
    const own = new AbortController()
    const stop = () => own.abort()
    signal.addEventListener('abort', stop, { once: true })
    const timer = setTimeout(stop, ASK_TIMEOUT_MS)
    let why: AskFailure = 'unavailable'
    let again = true
    try {
      const res = await doFetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), signal: own.signal })
      if (res.ok) {
        const answer = (await res.json()) as MoveAnswerBody
        if (signal.aborted) return null
        if (typeof answer?.move?.uci === 'string' && Number.isFinite(answer.think_ms)) return { ok: true, answer }
      } else {
        why = WHY[res.status] ?? 'unavailable'
        again = res.status >= 500
      }
    } catch {  } finally {
      clearTimeout(timer)
      signal.removeEventListener('abort', stop)
    }
    if (signal.aborted) return null
    if (!again || attempt === 2) return { ok: false, why }
    await pause(ASK_AGAIN_MS, signal)
    if (signal.aborted) return null
  }
}
