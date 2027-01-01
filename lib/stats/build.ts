import { eventFunnel, type EventRecord } from '@/lib/analytics/usage-report'
import { RANGES, type RangeKey, type RangeStats, type StatsDay, type StatsReport } from './ranges'

export interface StatsRows {
  accounts: string[]
  reports: Array<{ user_id: string | null; at: string }>
  answers: Array<{ user_id: string | null; at: string }>
  games: Array<{ user_id: string | null; at: string }>
  events: EventRecord[] | null
}

export function safeZone(zone: string | null | undefined): string {
  if (!zone) return 'UTC'
  try {
    return new Intl.DateTimeFormat('en-US', { timeZone: zone }).resolvedOptions().timeZone
  } catch {
    return 'UTC'
  }
}

const DAY = 86_400_000
const asDay = (ms: number) => new Date(ms).toISOString().slice(0, 10)
const addDays = (day: string, n: number) => asDay(Date.parse(`${day}T00:00:00Z`) + n * DAY)

export function buildStats(rows: StatsRows, now: number, zone: string): StatsReport {
  const format = new Intl.DateTimeFormat('en-CA', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23' })
  const known = new Map<number, { day: string; hour: number }>()
  const local = (ms: number) => {
    const quarter = Math.floor(ms / 900_000)
    let at = known.get(quarter)
    if (!at) {
      const p = Object.fromEntries(format.formatToParts(ms).map((x) => [x.type, x.value]))
      at = { day: `${p.year}-${p.month}-${p.day}`, hour: Number(p.hour) }
      known.set(quarter, at)
    }
    return at
  }
  const time = (iso: string) => {
    const t = Date.parse(iso)
    return Number.isFinite(t) && t <= now ? t : null
  }

  const today = local(now).day
  const events = rows.events ?? []
  const firstOf = (list: readonly string[]) => list.reduce<number | null>((min, iso) => {
    const t = time(iso)
    return t === null || (min !== null && min <= t) ? min : t
  }, null)
  const guestsFrom = firstOf(events.map((e) => e.created_at))
  const guestsSince = guestsFrom === null ? null : local(guestsFrom).day
  const singles = events.filter((e) => e.name === 'game_reviewed')
  const singlesFrom = firstOf(singles.map((e) => e.created_at))
  const singlesSince = singlesFrom === null ? null : local(singlesFrom).day
  const starts = [rows.accounts, ...[rows.reports, rows.answers, rows.games].map((l) => l.map((r) => r.at)), events.map((e) => e.created_at)]
    .map(firstOf).filter((t): t is number => t !== null)
  const first = starts.length > 0 ? local(Math.min(...starts)).day : today

  const byDay = new Map<string, StatsDay>()
  for (let day = first; day <= today; day = addDays(day, 1)) {
    byDay.set(day, { day, guests: guestsSince !== null && day >= guestsSince ? 0 : null, singles: singlesSince !== null && day >= singlesSince ? 0 : null, signups: 0, reports: 0, answers: 0, games: 0 })
  }
  const add = (iso: string, key: 'guests' | 'singles' | 'signups' | 'reports' | 'answers' | 'games') => {
    const t = time(iso)
    const row = t === null ? undefined : byDay.get(local(t).day)
    if (row) row[key] = (row[key] ?? 0) + 1
  }
  rows.accounts.forEach((at) => add(at, 'signups'))
  rows.reports.forEach((r) => add(r.at, 'reports'))
  rows.answers.forEach((r) => add(r.at, 'answers'))
  rows.games.forEach((r) => add(r.at, 'games'))
  events.forEach((e) => { if (e.name === 'guest_analysis_started') add(e.created_at, 'guests') })
  singles.forEach((e) => add(e.created_at, 'singles'))

  const seen: Array<{ account: string | null; who: string; t: number; day: string; hour: number }> = []
  const see = (account: string | null, guest: string | null, iso: string) => {
    const t = time(iso)
    const who = account ?? guest
    if (t !== null && who) seen.push({ account, who, t, ...local(t) })
  }
  for (const r of [...rows.reports, ...rows.answers, ...rows.games]) see(r.user_id, null, r.at)
  for (const e of events) see(e.user_id, e.guest_key, e.created_at)

  const days = Array.from(byDay.values())
  const ranges = Object.fromEntries(RANGES.map(({ key, days: length }) => {
    const from = length === null ? first : addDays(today, 1 - length)
    const inRange = seen.filter((s) => s.day >= from)
    const daysOf = new Map<string, Set<string>>()
    const hours = Array.from({ length: 7 }, () => Array<number>(24).fill(0))
    const counted = new Set<string>()
    for (const s of inRange) {
      if (s.account) daysOf.set(s.account, (daysOf.get(s.account) ?? new Set<string>()).add(s.day))
      const once = `${s.who} ${s.day} ${s.hour}`
      if (counted.has(once)) continue
      counted.add(once)
      hours[(new Date(`${s.day}T00:00:00Z`).getUTCDay() + 6) % 7][s.hour]++
    }
    const oldest = events.reduce((min, e) => {
      const t = time(e.created_at)
      return t !== null && t < min && local(t).day >= from ? t : min
    }, now)
    const stats: RangeStats = {
      active: daysOf.size,
      returned: Array.from(daysOf.values()).filter((d) => d.size > 1).length,
      funnel: rows.events ? eventFunnel(events, now, (now - oldest + 1) / DAY) : null,
      hours,
    }
    return [key, stats]
  })) as Record<RangeKey, RangeStats>

  return { now, zone, days, ranges, guestsSince, singlesSince }
}
