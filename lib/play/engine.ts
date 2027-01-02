export type EngineKind = 'fake' | 'maia2'

type Env = Record<string, string | undefined>

export const engineKind = (env: Env = process.env): EngineKind => (env.MAIA_URL || env.MAIA_PLAY === 'on' ? 'maia2' : 'fake')

export const livePlayEnabled = (env: Env = process.env): boolean => engineKind(env) === 'maia2'

export function playFromPosition(
  gameId: string,
  rootPly: number,
  env: Record<string, string | undefined> = process.env
): { game_id: string; ply: number } | null {
  return livePlayEnabled(env) ? { game_id: gameId, ply: rootPly - 1 } : null
}
