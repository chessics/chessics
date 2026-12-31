import type { GuestReportResult } from '@/types/guest'

export type GuestReport = { ready: boolean; found: string | null }

export async function guestReport(sessionToken: string, doFetch: typeof fetch = fetch): Promise<GuestReport> {
  try {
    const res = await doFetch(`/api/guest/result?for=signup&sessionToken=${encodeURIComponent(sessionToken)}`)
    if (!res.ok) return { ready: false, found: null }
    const body = (await res.json()) as GuestReportResult
    const [{ canonicalGuestResult, guestBlunders, guestLeadMoves, guestOutOfNowhere, guestReasons }, { outOfNowhereSentence }] = await Promise.all([
      import('@/lib/diagnosis/guest'),
      import('@/lib/diagnosis/out-of-nowhere'),
    ])
    const result = canonicalGuestResult(body)
    if (body.reportV2 === true) {
      const { headlineOf, lossesIn } = await import('@/lib/report/headline')
      return { ready: true, found: headlineOf(guestBlunders(result), guestLeadMoves(result), result.batch_report.game_count, lossesIn(result.games), guestReasons(result))?.text ?? null }
    }
    return { ready: true, found: outOfNowhereSentence(guestOutOfNowhere(result), result.batch_report.game_count) }
  } catch {
    return { ready: false, found: null }
  }
}

export const GUEST_WAIT_SCRIPT = `try{if(localStorage.getItem('chessics_session'))document.documentElement.dataset.guestWait=''}catch(e){}`
export const markGuestWait = (on: boolean) => {
  if (on) document.documentElement.dataset.guestWait = ''
  else delete document.documentElement.dataset.guestWait
}
