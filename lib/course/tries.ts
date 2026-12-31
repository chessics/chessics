import { onAccount } from '@/lib/accounts/rules'
import { allRows } from '@/lib/supabase/row-cap'
import { createServiceClient } from '@/lib/supabase/service'
import type { SupabaseClient } from '@supabase/supabase-js'
import type { FinishTarget, TryResult, TryRow } from './finish'
import { isChapterKey } from './progress'
import { openText, sealText, UUID } from './try-ref'

const COLUMNS = 'chapter, game_id, ply_number, stage, move, result, ends_set, created_at'
const MOST_MS = 24 * 60 * 60 * 1000

export async function readTries(supabase: SupabaseClient, userId: string, account: string | null): Promise<TryRow[] | null> {
  const { data, error } = await allRows<TryRow>((a, b) =>
    onAccount(supabase.from('course_tries').select(COLUMNS).eq('user_id', userId), account ?? undefined)
      .order('created_at', { ascending: true })
      .order('id', { ascending: true })
      .range(a, b)
  )
  if (error) {
    console.error('[course] tries:', error.message)
    return null
  }
  return data
}

export interface Commit {
  move: string | null
  result: TryResult
  ms: number | null
}

export async function writeTry(userId: string, t: SealedTry, c: Commit): Promise<boolean> {
  const { error } = await createServiceClient().from('course_tries').insert({
    user_id: userId,
    account_id: t.account,
    chapter: t.chapter,
    danger: t.key,
    game_id: t.gameId,
    ply_number: t.ply,
    stage: t.stage,
    move: c.move,
    result: c.result,
    ends_set: t.last,
    time_to_commit_ms: c.ms,
  })
  if (error) console.error('[course] try not saved:', error.message)
  return !error
}

export const commitMs = (v: unknown): number | null => (typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= MOST_MS ? v : null)

export type SealedTry = FinishTarget & { account: string | null }

export function sealFinish(key: Buffer, userId: string, t: SealedTry): string {
  return sealText(key, userId, ['finish', t.chapter, t.key, t.kind, t.stage, t.last ? '1' : '0', t.gameId, t.ply, t.account ?? '-'].join(':'))
}

export function openFinish(key: Buffer, userId: string, ref: unknown): SealedTry | null {
  const [name, chapter, danger, kind, stage, last, gameId, ply, account, extra] = openText(key, userId, ref)?.split(':') ?? []
  if (name !== 'finish' || extra !== undefined || !isChapterKey(chapter) || !isChapterKey(danger)) return null
  if ((kind !== 'slip' && kind !== 'save') || (stage !== 'practice' && stage !== 'check') || (last !== '0' && last !== '1')) return null
  if (!UUID.test(gameId ?? '') || !/^[1-9][0-9]{0,3}$/.test(ply ?? '') || !(account === '-' || UUID.test(account ?? ''))) return null
  return { chapter, key: danger, kind, stage, last: last === '1', gameId, ply: Number(ply), account: account === '-' ? null : account }
}
