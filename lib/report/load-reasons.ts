import type { SupabaseClient } from '@supabase/supabase-js'
import type { CourseMove } from '@/lib/course/course'
import type { InstanceFacts } from '@/lib/diagnosis/finding'
import { createServiceClient } from '@/lib/supabase/service'
import { MAX_IDS_PER_REQUEST } from '@/lib/supabase/row-cap'
import { reasonsFrom } from './blunder-lines'
import type { Reasons } from './reason-words'

const NO_TABLE = new Set(['42P01', 'PGRST205'])

interface Row { game_id: string; ply_number: number; lines: unknown }

export async function loadReasons(
  sudden: readonly InstanceFacts[],
  moves: readonly CourseMove[] | null,
  verified?: PromiseLike<unknown>,
  client: () => Pick<SupabaseClient, 'from'> = createServiceClient
): Promise<{ reasons: Reasons | undefined; complete: boolean }> {
  if (sudden.length === 0) return { reasons: undefined, complete: true }
  const ids = Array.from(new Set(sudden.map((i) => i.gameId)))
  try {
    await verified
    const db = client()
    const chunks = Array.from({ length: Math.ceil(ids.length / MAX_IDS_PER_REQUEST) }, (_, i) => ids.slice(i * MAX_IDS_PER_REQUEST, (i + 1) * MAX_IDS_PER_REQUEST))
    const reads = await Promise.all(chunks.map((c) => db.from('blunder_lines').select('game_id, ply_number, lines').in('game_id', c)))
    const failed = reads.find((r) => r.error)?.error
    if (failed) return { reasons: undefined, complete: NO_TABLE.has(failed.code) }
    const rows = reads.flatMap((r) => (r.data ?? []) as Row[])
    return { reasons: reasonsFrom(rows.map((r) => ({ gameId: r.game_id, ply: r.ply_number, lines: r.lines })), sudden, moves), complete: true }
  } catch {
    return { reasons: undefined, complete: false }
  }
}
