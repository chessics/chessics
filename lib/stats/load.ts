import { allRows } from '@/lib/supabase/row-cap'
import { MAX_PAGES, type EventRecord } from '@/lib/analytics/usage-report'
import { buildStats, safeZone } from './build'
import { OUR_TESTS } from './our-tests'
import { testAccounts } from './owner'
import type { StatsReport } from './ranges'

export interface StatsData extends StatsReport {
  events: 'ok' | 'not_applied' | 'error'
  cut: boolean
}

export function isMissingTable(message: string): boolean {
  return /does not exist|could not find the table/i.test(message)
}

type Answer = { data: Record<string, string | null>[] | null; error: { message: string } | null }
interface Query extends PromiseLike<Answer & { count?: number | null }> {
  order(column: string, opts: { ascending: boolean }): Query
  range(from: number, to: number): PromiseLike<Answer>
}
export interface StatsClient {
  from(table: string): { select(columns: string, opts?: { count: 'exact'; head: true }): Query }
}

const PAGE = 1000

async function readAll(client: StatsClient, table: string, columns: string, at: string): Promise<{ rows: Record<string, string | null>[]; cut: boolean }> {
  const { count } = await client.from(table).select('id', { count: 'exact', head: true })
  const { data, error } = await allRows(
    (from, to) => client.from(table).select(columns).order(at, { ascending: true }).order('id', { ascending: true }).range(from, to),
    PAGE, MAX_PAGES, count ?? 0
  )
  if (error) throw new Error(`reading ${table}: ${error.message}`)
  return { rows: data, cut: data.length >= PAGE * MAX_PAGES }
}

export async function loadStats(client: StatsClient, now: number, zone?: string | null): Promise<StatsData> {
  const [accounts, reports, answers, games, events] = await Promise.all([
    readAll(client, 'profiles', 'id, created_at', 'created_at'),
    readAll(client, 'batch_reports', 'id, user_id, generated_at', 'generated_at'),
    readAll(client, 'interactions', 'id, user_id, created_at', 'created_at'),
    readAll(client, 'games', 'id, user_id, created_at', 'created_at'),
    readAll(client, 'events', 'id, name, user_id, guest_key, created_at', 'created_at').catch((err: Error) => {
      const missing = isMissingTable(err.message)
      if (!missing) console.error('[stats] events read failed')
      return missing ? ('not_applied' as const) : ('error' as const)
    }),
  ])
  const read = typeof events === 'string' ? null : events
  const ours = testAccounts()
  const theirs = (rows: Record<string, string | null>[], who = 'user_id') => rows.filter((r) => !ours.has(r[who] ?? ''))
  const dated = (rows: Record<string, string | null>[], at = 'created_at') => theirs(rows).map((r) => ({ user_id: r.user_id, at: r[at] ?? '' }))
  return {
    ...buildStats({
      accounts: theirs(accounts.rows, 'id').map((r) => r.created_at ?? ''),
      reports: dated(reports.rows, 'generated_at'),
      answers: dated(answers.rows),
      games: dated(games.rows),
      events: read && theirs(read.rows).filter((r) => !OUR_TESTS.has(r.id ?? '')).map((r): EventRecord => ({ name: r.name ?? '', user_id: r.user_id, guest_key: r.guest_key, created_at: r.created_at ?? '' })),
    }, now, safeZone(zone)),
    events: typeof events === 'string' ? events : 'ok',
    cut: [accounts, reports, answers, games, read].some((r) => r?.cut),
  }
}
