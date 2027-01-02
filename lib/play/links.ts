import type { PlayMode } from './setup'

export function playHref(mode: PlayMode, gameId: string, ply: number, from?: 'train' | number): string {
  const base = mode === 'live' ? '/play' : '/dev/play'
  return `${base}?game=${encodeURIComponent(gameId)}&ply=${ply}${from !== undefined ? `&from=${from}` : ''}`
}

export function backLink(mode: PlayMode, reviewHref: string, ply: number, from: string | undefined): { href: string; label: string } {
  if (from === 'train') return { href: mode === 'live' ? '/train' : '/dev/train', label: 'Back to training' }
  const at = from && /^\d{1,4}$/.test(from) ? `card=${from}` : `at=${ply}`
  return { href: `${reviewHref}${reviewHref.includes('?') ? '&' : '?'}${at}`, label: 'Back to the review' }
}
