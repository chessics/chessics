import type { Funnel } from '@/lib/analytics/usage-report'

export const RANGES = [
  { key: 'week', label: '7 days', days: 7 },
  { key: 'month', label: '30 days', days: 30 },
  { key: 'quarter', label: '90 days', days: 90 },
  { key: 'all', label: 'All time', days: null },
] as const
export type RangeKey = (typeof RANGES)[number]['key']

export interface StatsDay {
  day: string
  guests: number | null
  singles: number | null
  signups: number
  reports: number
  answers: number
  games: number
}

export interface RangeStats {
  active: number
  returned: number
  funnel: Funnel | null
  hours: number[][]
}

export interface StatsReport {
  now: number
  zone: string
  days: StatsDay[]
  ranges: Record<RangeKey, RangeStats>
  guestsSince: string | null
  singlesSince: string | null
}

export type Metric = 'guests' | 'singles' | 'signups' | 'reports' | 'answers'

export function daysIn(days: readonly StatsDay[], range: RangeKey): StatsDay[] {
  const length = RANGES.find((r) => r.key === range)!.days
  return length === null ? [...days] : days.slice(-length)
}

export function total(days: readonly StatsDay[], metric: Metric): number | null {
  const known = days.flatMap((d) => (d[metric] === null ? [] : [d[metric] as number]))
  return known.length === 0 ? null : known.reduce((a, b) => a + b, 0)
}

export function totalBefore(days: readonly StatsDay[], range: RangeKey, metric: Metric): number | null {
  const length = RANGES.find((r) => r.key === range)!.days
  if (length === null || days.length < length * 2) return null
  const before = days.slice(-length * 2, -length)
  return before.some((d) => d[metric] === null) ? null : total(before, metric)
}

export interface Bucket {
  from: string
  to: string
  value: number | null
}

export const DAILY_BARS = 100
const WEEKLY_BARS = 104

export function buckets(days: readonly StatsDay[], metric: Metric): Bucket[] {
  const size = days.length <= DAILY_BARS ? 1 : days.length <= WEEKLY_BARS * 7 ? 7 : 28
  const out: Bucket[] = []
  for (let end = days.length; end > 0; end -= size) {
    const part = days.slice(Math.max(0, end - size), end)
    out.push({ from: part[0].day, to: part[part.length - 1].day, value: total(part, metric) })
  }
  return out.reverse()
}

export function niceTop(max: number): number {
  for (let ten = 1; ; ten *= 10) for (const n of [1, 2, 4, 5, 6, 8]) if (n * ten >= Math.max(max, 4) && (n * ten) % 2 === 0) return n * ten
}
