import type { SupabaseClient } from '@supabase/supabase-js'
import type { ReportBlunders } from '../diagnosis/out-of-nowhere'
import { headlineOf, type ReportHeadline } from './headline'
import { loadLeadMoves } from './lead-moves'
import { loadReasons } from './load-reasons'

export async function readHeadline(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- the server and the service clients differ only in generics
  supabase: SupabaseClient<any, any, any>, blunders: ReportBlunders, gameCount: number, losses: number, verified?: PromiseLike<unknown>,
): Promise<{ headline: ReportHeadline | null; complete: boolean }> {
  const moves = await loadLeadMoves(supabase, blunders.sudden)
  const { reasons, complete } = await loadReasons(blunders.sudden, moves, verified)
  return { headline: headlineOf(blunders, moves, gameCount, losses, reasons), complete: moves !== null && complete }
}
