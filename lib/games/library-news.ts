import { countNoun } from '@/lib/count-noun'

export interface NewsGame {
  id: string
  opponent: string | null
}

export interface NewsInput {
  followed: readonly (NewsGame & { state: 'running' | 'ready' | 'failed' })[]
  step: number
  held: number
  waiting: readonly NewsGame[]
  filled?: boolean
  refused: string | null
  max: number
}

export interface News {
  kind: 'busy' | 'held' | 'ready' | 'failed' | 'refused' | 'offer'
  text: string
  label: string | null
  ids: string[]
}

export function libraryNews({ followed, step, held, waiting, filled = false, refused, max }: NewsInput): News | null {
  const ids = (state: string) => followed.filter((g) => g.state === state).map((g) => g.id)
  const [running, ready, failed] = [ids('running'), ids('ready'), ids('failed')]
  const n = followed.length
  const against = (g: NewsGame) => `our game against ${g.opponent || 'an unknown opponent'}`

  if (running.length > 0) {
    return {
      kind: 'busy',
      text: refused ? `Analyzing ${countNoun(running.length, 'game')}; the limit stopped the rest` : n === 1 ? `Analyzing y${against(followed[0])}` : `Analyzing ${n} games`,
      label: n === 1 ? `Step ${step} of 3` : `${ready.length} of ${n} ready`,
      ids: running,
    }
  }
  if (held > 0) return { kind: 'held', text: countNoun(held, 'new game'), label: held === 1 ? 'Show it' : 'Show them', ids: [] }
  if (ready.length > 0) {
    return {
      kind: 'ready',
      text: failed.length > 0 ? `${ready.length} ready, ${failed.length} didn’t finish.` : n === 1 ? `Y${against(followed[0])} is ready.` : `${n} reviews are ready.`,
      label: ready.length === 1 ? 'Open review' : 'Review the first',
      ids: ready,
    }
  }
  if (refused) return { kind: 'refused', text: refused, label: null, ids: [] }
  if (failed.length > 0) {
    return { kind: 'failed', text: failed.length === 1 ? 'The analysis didn’t start or finish.' : `${failed.length} analyses didn’t start or finish.`, label: 'Try again', ids: failed }
  }
  if (waiting.length === 0) return null
  return {
    kind: 'offer',
    text: filled ? `Your ${countNoun(waiting.length, 'game')} ${waiting.length === 1 ? 'is' : 'are'} in.` : waiting.length === 1 ? `Y${against(waiting[0])} is in.` : `${waiting.length} new games are in.`,
    label: waiting.length === 1 ? 'Analyze it' : waiting.length > max ? `Analyze the newest ${max}` : `Analyze all ${waiting.length}`,
    ids: waiting.slice(0, max).map((g) => g.id),
  }
}
