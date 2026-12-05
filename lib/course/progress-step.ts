export interface PracticeState {
  sawPractice: boolean
  recorded: boolean
}

export interface ProgressTarget {
  url: string
  account: string | null
}

export async function sendProgress(
  fetchImpl: (url: string, init: { method: string; headers: Record<string, string>; body: string }) => Promise<{ ok: boolean }>,
  target: ProgressTarget,
  chapter: string
): Promise<boolean> {
  try {
    const res = await fetchImpl(target.url, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ chapter, account: target.account }),
    })
    return res.ok
  } catch {
    return false
  }
}

export const UNSAVED_START = "Your start wasn't saved, so this test hasn't begun: reload the page and finish Practice again."

export function practiceStep(state: PracticeState, to: number, canRecord: boolean): { state: PracticeState; record: boolean } {
  const sawPractice = state.sawPractice || to === 2
  const record = canRecord && to === 3 && sawPractice && !state.recorded
  return { state: { sawPractice, recorded: state.recorded || record }, record }
}
