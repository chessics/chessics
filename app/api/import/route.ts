import { NextRequest, NextResponse } from 'next/server'
import { Redis } from '@upstash/redis'
import { createClient } from '@/lib/supabase/server'
import { trackSignup } from '@/lib/analytics/track'
import { autoImportEnabled, linkedAccountsEnabled } from '@/lib/flags'
import { claimGames, linkAccount, listAccounts } from '@/lib/accounts/store'
import { checkName } from '@/lib/accounts/exists'
import { activeCookie } from '@/lib/accounts/cookie'
import { ACTIVE_ACCOUNT_COOKIE, cleanUsername, isAccountPlatform, pickActive } from '@/lib/accounts/rules'
import { checkLimits, RATE_LIMITS, tooManyRequests, userKey } from '@/lib/ratelimit'
import {
  accountOwners, fetchOlder, IMPORT_EVERY_S, importAccountPlatform, ImportWriteError, NEW_GAMES_EVERY_S, newGamesKey,
  PLATFORMS, recentKey, type AccountImportArgs, type OnStored, type Platform,
} from '@/lib/import/account'
import { IMPORT_STREAM_TYPE, type ImportEvent } from '@/lib/import/stream'
import { IMPORT_BUDGET_MS } from '@/lib/import/run'
import { AROUND_S, visitedKey } from '@/lib/import/background'

export const maxDuration = 30

const OLDER_GAMES = 50

const redis = new Redis({
  url: process.env.UPSTASH_REDIS_REST_URL!,
  token: process.env.UPSTASH_REDIS_REST_TOKEN!,
})

type Target = { platform: Platform; username: string; accountId?: string }

async function namedAccount(req: NextRequest): Promise<{ platform: Platform; username: string } | 'invalid' | null> {
  const text = await req.text().catch(() => '')
  if (!text) return null
  let body: unknown
  try {
    body = JSON.parse(text)
  } catch {
    return 'invalid'
  }
  if (typeof body !== 'object' || body === null || Array.isArray(body)) return 'invalid'
  const { platform, username } = body as { platform?: unknown; username?: unknown }
  const name = cleanUsername(username)
  return isAccountPlatform(platform) && name ? { platform, username: name } : 'invalid'
}

async function claimTurn(key: string, seconds: number): Promise<boolean> {
  try {
    return (await redis.set(key, String(Date.now()), { nx: true, ex: seconds })) !== null
  } catch (err) {
    console.error('[import] throttle unreachable, importing anyway:', err)
    return true
  }
}

async function turnLeft(key: string, seconds: number): Promise<number> {
  try {
    const left = Math.ceil((Number(await redis.get(key)) + seconds * 1000 - Date.now()) / 1000)
    return Number.isFinite(left) ? Math.min(seconds, Math.max(1, left)) : seconds
  } catch {
    return seconds
  }
}

export async function POST(req: NextRequest): Promise<Response> {
  const startedAt = Date.now()
  if (!autoImportEnabled()) return NextResponse.json({ error: 'not_found' }, { status: 404 })

  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'unauthorized' }, { status: 401 })
  trackSignup(user)

  const limit = await checkLimits([{ rule: RATE_LIMITS.gameImport, key: userKey(user.id) }])
  if (!limit.allowed) return tooManyRequests(limit)

  await redis.set(visitedKey(user.id), String(startedAt), { ex: AROUND_S }).catch((err) => console.error('[import] visit not noted:', err))

  const closely = !new URL(req.url).searchParams.has('steady')

  const named = await namedAccount(req)
  if (named === 'invalid') return NextResponse.json({ error: 'invalid_username' }, { status: 400 })

  let targets: Target[]
  let accounts: Awaited<ReturnType<typeof listAccounts>> = []
  let shown: string | undefined
  try {
    if (linkedAccountsEnabled()) {
      const listed = await listAccounts(supabase, user.id)
      shown = pickActive(listed, req.cookies.get(ACTIVE_ACCOUNT_COOKIE)?.value)?.id
      accounts = [...listed.filter((a) => a.id === shown), ...listed.filter((a) => a.id !== shown)]
      targets = accounts.map((a) => ({ platform: a.platform, username: a.username, accountId: a.id }))
    } else {
      const owners = await accountOwners(supabase, user.id)
      targets = PLATFORMS.filter((p) => owners[p]).map((p) => ({ platform: p, username: owners[p]! }))
    }
  } catch (err) {
    console.error('[import] owner read error:', err)
    return NextResponse.json({ error: 'import_failed' }, { status: 500 })
  }

  let first = false
  let cookie: ReturnType<typeof activeCookie> | null = null
  if (named && targets.length === 0) {
    const check = await checkName(named.platform, named.username)
    if (check.kind === 'not_found') return NextResponse.json({ error: 'username_not_found' }, { status: 404 })
    if (check.kind === 'unknown') return NextResponse.json({ error: 'site_unavailable' }, { status: 503 })
    let accountId: string | undefined
    if (linkedAccountsEnabled()) {
      try {
        accountId = (await linkAccount(supabase, user.id, named.platform, check.username)).account.id
      } catch (err) {
        console.error('[import] link:', err)
        return NextResponse.json({ error: 'import_failed' }, { status: 500 })
      }
      cookie = activeCookie(accountId)
      shown = accountId
    }
    targets = [{ platform: named.platform, username: check.username, accountId }]
    first = true
  }
  if (targets.length === 0) return NextResponse.json({ imported: 0, skipped: 'no_account_name' })

  const whole = await claimTurn(recentKey(user.id), IMPORT_EVERY_S)
  const turn = await claimTurn(newGamesKey(user.id), NEW_GAMES_EVERY_S)
  if (!whole && !turn && !first) {
    return NextResponse.json({ imported: 0, skipped: 'recent', retryAfter: await turnLeft(newGamesKey(user.id), NEW_GAMES_EVERY_S) })
  }

  const run = async (onStored?: OnStored) => {
    if (whole) {
      try {
        for (const a of accounts) await claimGames(supabase, user.id, a)
      } catch (err) {
        console.error('[import] claim games:', err)
      }
    }

    let imported = 0
    let failed = false
    let more = false
    let asOf: number | undefined
    const unreachable = new Set<Platform>()
    const missing = new Set<Platform>()
    await Promise.all(targets.map(async (target) => {
      const args: AccountImportArgs = {
        supabase,
        redis,
        userId: user.id,
        platform: target.platform,
        username: target.username,
        accountId: target.accountId,
        deadline: startedAt + IMPORT_BUDGET_MS,
        newOnly: !whole && !first,
        closely,
        onStored: target.accountId === shown ? onStored : undefined,
      }
      try {
        const result = await importAccountPlatform(args)
        imported += result.inserted
        if (target.accountId === shown && result.asOf) asOf = result.asOf
        if (result.unanswered) unreachable.add(target.platform)
        else if (result.cut && result.inserted > 0) more = true
        if (first && result.inserted === 0 && !result.cut) {
          imported += (await fetchOlder({ ...args, needed: OLDER_GAMES, filter: 'rapid_blitz' })).inserted
        }
      } catch (err) {
        if (err instanceof ImportWriteError) failed = true
        else if ((err as { status?: number }).status === 404) missing.add(target.platform)
        else unreachable.add(target.platform)
        console.error(`[import] ${target.platform} ${target.username}:`, err)
      }
    }))

    if (failed || more || unreachable.size > 0) {
      try {
        if (failed || more || (whole && unreachable.size > 0)) await redis.del(recentKey(user.id))
        if (failed || unreachable.size > 0) await redis.del(newGamesKey(user.id))
      } catch {
      }
    }
    return { imported, failed, unreachable: Array.from(unreachable), missing: Array.from(missing), more, ...(asOf ? { asOf } : {}) }
  }

  if (!req.headers.get('accept')?.includes(IMPORT_STREAM_TYPE)) {
    const { imported, failed } = await run()
    return failed ? NextResponse.json({ error: 'import_failed', imported }, { status: 500 }) : NextResponse.json({ imported })
  }

  const encoder = new TextEncoder()
  const body = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (event: ImportEvent) => {
        try {
          controller.enqueue(encoder.encode(`${JSON.stringify(event)}\n`))
        } catch {
        }
      }
      send({ type: 'start', sites: Array.from(new Set(targets.filter((t) => t.accountId === shown).map((t) => t.platform))) })
      try {
        send({ type: 'done', ...(await run((games) => send({ type: 'games', games }))) })
      } catch (err) {
        console.error('[import]', err)
        send({ type: 'done', imported: 0, failed: true, unreachable: [], missing: [], more: false })
      }
      try {
        controller.close()
      } catch {
      }
    },
  })
  const res = new NextResponse(body, {
    headers: { 'Content-Type': IMPORT_STREAM_TYPE, 'Cache-Control': 'no-store', 'X-Accel-Buffering': 'no' },
  })
  if (cookie) res.cookies.set(cookie)
  return res
}
