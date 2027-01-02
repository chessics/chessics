import { createFakeMaiaClient, createHttpMaiaClient, type MaiaClient } from '@/lib/maia/client'
import { localMaia } from '@/lib/maia/local'
import { engineKind, type EngineKind } from './engine'

const nothing = async () => undefined

export function maiaFromEnv(
  env: Record<string, string | undefined> = process.env,
  doFetch: typeof fetch = fetch,
): { client: MaiaClient; engine: EngineKind; warm: () => Promise<void> } {
  const engine = engineKind(env)
  if (env.MAIA_URL) return { client: createHttpMaiaClient({ url: env.MAIA_URL, token: env.MAIA_TOKEN || null, fetch: doFetch }), engine, warm: nothing }
  if (engine === 'maia2') return { client: localMaia, engine, warm: localMaia.warm }
  return { client: createFakeMaiaClient(), engine, warm: nothing }
}
