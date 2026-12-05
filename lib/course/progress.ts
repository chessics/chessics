import type { ChapterKey } from './course'

interface Store {
  from: (table: string) => any // eslint-disable-line @typescript-eslint/no-explicit-any
}

export const CHAPTER_KEYS: readonly ChapterKey[] = ['moved', 'lastmove', 'mate']

export const isChapterKey = (v: unknown): v is ChapterKey => typeof v === 'string' && (CHAPTER_KEYS as readonly string[]).includes(v)

export async function readFinishedAt(
  supabase: Store,
  userId: string,
  accountId: string | null,
  chapter: ChapterKey
): Promise<string | null | 'failed'> {
  let q = supabase.from('course_progress').select('practice_finished_at').eq('user_id', userId).eq('chapter', chapter)
  q = accountId === null ? q.is('account_id', null) : q.eq('account_id', accountId)
  const { data, error } = await q.maybeSingle()
  if (error) return 'failed'
  const at = (data as { practice_finished_at?: unknown } | null)?.practice_finished_at
  return typeof at === 'string' ? at : null
}

export async function recordFinished(
  supabase: Store,
  row: { userId: string; accountId: string | null; chapter: ChapterKey }
): Promise<boolean> {
  const { error } = await supabase
    .from('course_progress')
    .insert({ user_id: row.userId, account_id: row.accountId, chapter: row.chapter })
  return !error || (error as { code?: string }).code === '23505'
}

export function progressAccount(id: string | null | undefined): string | null | undefined {
  return id === undefined ? null : id === null ? undefined : id
}
