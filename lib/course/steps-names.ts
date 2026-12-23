export const CHAPTER_STEPS = [
  { key: 'see', label: 'See it' },
  { key: 'learn', label: 'Learn it' },
  { key: 'practice', label: 'Practice' },
  { key: 'prove', label: 'Prove it' },
] as const

export const stepFrom = (q: unknown): number => Math.max(0, CHAPTER_STEPS.findIndex(s => s.key === q))
