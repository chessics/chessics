import type { Game } from '@/lib/supabase/types'

export const RESULT_BADGE = {
  win: { letter: 'W', word: 'Win' },
  loss: { letter: 'L', word: 'Loss' },
  draw: { letter: 'D', word: 'Draw' },
} as const

export default function ResultBadge({ result }: { result: Game['result'] }) {
  const s = result ? RESULT_BADGE[result] : null
  return (
    <span className="lib-result" data-result={result ?? undefined}>
      <span aria-hidden="true">{s?.letter ?? '?'}</span>
      <span className="sr-only">{s?.word ?? 'Result unknown'}</span>
    </span>
  )
}
