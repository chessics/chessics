import type { GuestSessionResult } from '@/types/guest'

export type GuestReport = { ready: boolean; found: string | null }

export async function guestReport(sessionToken: string, doFetch: typeof fetch = fetch): Promise<GuestReport> {
  try {
    const res = await doFetch(`/api/guest/result?for=signup&sessionToken=${encodeURIComponent(sessionToken)}`)
    if (!res.ok) return { ready: false, found: null }
    const body = (await res.json()) as GuestSessionResult
    const [{ canonicalGuestResult, guestOutOfNowhere }, { outOfNowhereSentence }] = await Promise.all([
      import('@/lib/diagnosis/guest'),
      import('@/lib/diagnosis/out-of-nowhere'),
    ])
    const result = canonicalGuestResult(body)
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
