import type { Prefs } from '@/lib/settings/prefs'

const HOLD_START_MS = 1400
const STEP_MS = 1500
const PACE: Record<Prefs['replay'], number> = { fast: 0.55, normal: 1, slow: 1.7 }

export const replayWait = (index: number, speed: Prefs['replay']): number => (index === 0 ? HOLD_START_MS : STEP_MS) * PACE[speed]
