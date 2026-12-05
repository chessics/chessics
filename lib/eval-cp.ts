export function evalCp(v: unknown): number | null {
  if (typeof v === 'number') return Number.isFinite(v) ? v : null
  if (typeof v === 'string' && v.trim() !== '') {
    const n = Number(v)
    return Number.isFinite(n) ? n : null
  }
  return null
}

export const isFiniteCp = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)
