import type { NextStepRow } from './next-step'
import type { AnswerRow } from './position-answer'
import { createServiceClient } from '../supabase/service'
import { TRAINING_QUEUE_SOURCE_TABLE } from './queue'

// eslint-disable-next-line @typescript-eslint/no-require-imports -- Next's marker is conditional for Node scripts.
if (typeof window !== 'undefined') require('server-only')

export type StoredPosition = NextStepRow & AnswerRow & { time_floor_ms: number }

export function ownedPositions<Row>(userId: string, columns: string, gameFields?: string) {
  const games = gameFields ? `user_id, ${gameFields}` : 'user_id'
  return createServiceClient().from(TRAINING_QUEUE_SOURCE_TABLE)
    .select<string, Row>(`${columns}, games!inner(${games})`)
    .eq('games.user_id', userId)
}
