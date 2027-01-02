import { checkName } from '@/lib/accounts/exists'
import type { AccountPlatform } from '@/lib/accounts/rules'

const PAUSE_MS = 1000

export async function notFound(platform: AccountPlatform, username: string, again: () => Promise<Response>, pause = PAUSE_MS): Promise<Response> {
  const check = await checkName(platform, username)
  if (check.kind === 'not_found') throw Object.assign(new Error('Username not found'), { status: 404 })
  if (check.kind === 'found') {
    await new Promise((on) => setTimeout(on, pause))
    const res = await again()
    if (res.status !== 404) return res
  }
  throw Object.assign(new Error('The site is not sending games'), { status: 503 })
}
