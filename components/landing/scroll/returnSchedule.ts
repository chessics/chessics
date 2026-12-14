import { SPACING_MS } from '@/lib/training/session'

const DAY_MS = 24 * 60 * 60 * 1000
export const REVIEW_GAPS = [SPACING_MS.afterMiss / DAY_MS, ...SPACING_MS.afterCorrect.map((ms) => ms / DAY_MS)]
export const FIRST_DAYS = [0, 1, 2, 6, 17, 18]
export const CALENDAR_DAYS = 28

export interface Stamp { day: number; position: number; kind: 'missed' | 'held' | 'retired' }

export const schedule = FIRST_DAYS.map((first, position) => {
  const days = [first]
  for (const gap of REVIEW_GAPS) days.push(days[days.length - 1] + gap)
  const stamps: Stamp[] = days
    .map((day, k): Stamp => ({ day, position, kind: k === 0 ? 'missed' : k === SPACING_MS.retireAfterCorrectStreak ? 'retired' : 'held' }))
    .filter((st) => st.day < CALENDAR_DAYS)
  return { position, days, stamps }
})
