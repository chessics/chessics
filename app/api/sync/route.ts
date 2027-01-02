import { createHash } from 'node:crypto'
import type { Source } from '@/lib/analytics/source'
import { NextRequest, NextResponse } from 'next/server'
import { Redis } from '@upstash/redis'
import { createClient } from '@/lib/supabase/server'
import { fetchChessComGames } from '@/lib/sync/chess-com'
import { fetchLichessGames } from '@/lib/sync/lichess'
import type { SyncedGame } from '@/lib/sync/chess-com'
import type { LichessSyncedGame } from '@/lib/sync/lichess'
import { CONFIRM_EMAIL_CODE, CONFIRM_FROM, emailConfirmed } from '@/lib/auth/confirm-rule'
import { asksForEmail, callerKey, checkLimits, ipKey, newAnalysisChecks, RATE_LIMITS, tooManyRequests, userKey } from '@/lib/ratelimit'
import { ALL_GAMES_ANALYSED, batchSizeAllowed, noGamesCode, parseSyncBody, SIGN_UP_FOR_LARGER_BATCHES } from '@/lib/sync/request'
import { accountMayHold, NOT_YOUR_USERNAME, OWNER_SAMPLE } from '@/lib/sync/owner'
import { batchFromLibrary, type LibraryBatch } from '@/lib/import/analyse'
import { IMPORT_BUDGET_MS } from '@/lib/import/run'
import type { SupabaseClient } from '@supabase/supabase-js'
import { track, trackSignup } from '@/lib/analytics/track'
import { linkedAccountsEnabled } from '@/lib/flags'
import { linkAccount, listAccounts } from '@/lib/accounts/store'
import { checkName } from '@/lib/accounts/exists'
import { onAccount, syncTarget, type AccountPlatform } from '@/lib/accounts/rules'
import { activeCookie } from '@/lib/accounts/cookie'
import { QUEUED_STATUS_TTL_S } from '@/lib/sync/job-status'
import { batchKey, findRunning, reuseKey, guestShareKey, RUNNING_TTL_S, SHARE_TTL_S, shareGuestResult, takeRunning, type Found } from '@/lib/sync/running'
import { sameGamesReport } from '@/lib/sync/finish'
import { BATCH_GAMES_TTL_S, batchGameIdsKey, batchGamesKey, storedBatchGame } from '@/lib/sync/batch-games'

export const maxDuration = 30

const redis = new Redis({
  url: process.env.UPSTASH_REDIS_REST_URL!,
  token: process.env.UPSTASH_REDIS_REST_TOKEN!,
})

function estimatedMinutes(gameCount: number): number {
  if (gameCount <= 25) return 4
  if (gameCount <= 50) return 8
  return 15
}

function fetchErrorResponse(platform: AccountPlatform, apiErr: Error & { status?: number; code?: string }): NextResponse {
  if (apiErr.code === 'no_recent_rapid_blitz_games') {
    return NextResponse.json({ error: apiErr.code }, { status: 422 })
  }
  if (apiErr.status === 404) {
    return NextResponse.json({ error: 'Username not found' }, { status: 404 })
  }
  if (apiErr.status === 429) {
    return NextResponse.json({ error: `${platform}_busy` }, { status: 429 })
  }
  console.error('[sync] fetch error:', apiErr)
  return NextResponse.json({ error: `${platform}_silent` }, { status: 503 })
}

async function libraryHasGames(supabase: SupabaseClient, userId: string, accountId?: string): Promise<boolean> {
  const { data } = await onAccount(supabase.from('games').select('id').eq('user_id', userId), accountId).limit(1)
  return Array.isArray(data) && data.length > 0
}

type ShownGame = Parameters<typeof storedBatchGame>[0]

async function libraryGames(supabase: SupabaseClient, ids: string[]): Promise<ShownGame[]> {
  const { data } = await supabase
    .from('games')
    .select('id, pgn, opponent_username, result, played_at, time_control, user_color')
    .in('id', ids)
  const byId = new Map(((data ?? []) as (ShownGame & { id: string })[]).map((g) => [g.id, g]))
  return ids.flatMap((id) => byId.get(id) ?? [])
}

async function rememberBatchGames(jobId: string, gameCount: number, read: () => Promise<ShownGame[]>): Promise<void> {
  try {
    const games = await read()
    if (games.length === gameCount) await redis.set(batchGamesKey(jobId), JSON.stringify(games.map(storedBatchGame)), { ex: BATCH_GAMES_TTL_S })
  } catch (err) {
    console.error('[sync] batch games not kept:', err)
  }
}

function sameReport(platform: string, username: string, level: number, games: ShownGame[]): string {
  const ids = games.map((g) => ('platform_game_id' in g && g.platform_game_id) || g.pgn)
  return createHash('sha256').update(JSON.stringify([platform, username.toLowerCase(), level, ids])).digest('hex')
}

async function lookFor(key: string): Promise<{ found: Found | null; seen: string }> {
  try {
    return await findRunning(redis, key)
  } catch (err) {
    console.error('[sync] could not look for a running analysis:', err)
    return { found: null, seen: '' }
  }
}

export async function POST(req: NextRequest): Promise<NextResponse> {
  const startedAt = Date.now()
  let raw: unknown
  try {
    raw = await req.json()
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 })
  }

  const parsed = parseSyncBody(raw)
  if (typeof parsed === 'string') {
    return NextResponse.json({ error: parsed }, { status: 400 })
  }
  const { username, platform, batchSize, calibrationLevel, sessionToken, timeControlFilter, older } = parsed

  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  const userId = user?.id ?? null
  trackSignup(user)

  if (!userId && !sessionToken) {
    return NextResponse.json(
      { error: 'sessionToken required for pre-signup analysis' },
      { status: 400 }
    )
  }

  if (!batchSizeAllowed(batchSize, userId !== null)) {
    return NextResponse.json({ error: SIGN_UP_FOR_LARGER_BATCHES }, { status: 403 })
  }

  const confirmed = emailConfirmed(user)
  if (userId && !confirmed && batchSize >= CONFIRM_FROM) {
    return NextResponse.json({ error: CONFIRM_EMAIL_CODE }, { status: 403 })
  }

  const perCaller = await checkLimits([
    userId
      ? { rule: RATE_LIMITS.userAnalysis, key: userKey(userId) }
      : { rule: RATE_LIMITS.guestAnalysis, key: ipKey(req.headers) },
  ])
  if (!perCaller.allowed) return tooManyRequests(perCaller)

  let accountUserId = userId
  let accountId: string | undefined
  if (userId && linkedAccountsEnabled()) {
    try {
      const accounts = await listAccounts(supabase, userId)
      const target = syncTarget(accounts, platform, username)
      if (target.kind === 'linked') accountId = target.account.id
      else if (target.kind === 'link_first') {
        const check = await checkName(platform, username)
        if (check.kind === 'not_found') return NextResponse.json({ error: 'Username not found' }, { status: 404 })
        if (check.kind === 'unknown') return NextResponse.json({ error: `${platform}_silent` }, { status: 503 })
        accountId = (await linkAccount(supabase, userId, platform, check.username)).account.id
      }
      else {
        if (!sessionToken) return NextResponse.json({ error: NOT_YOUR_USERNAME }, { status: 403 })
        accountUserId = null
      }
    } catch (err) {
      console.error('[sync] linked accounts error:', err)
      return NextResponse.json({ error: 'Failed to read account' }, { status: 500 })
    }
  } else if (userId) {
    const { data: earliest, error: ownerError } = await supabase
      .from('games')
      .select('pgn, platform, user_color')
      .eq('user_id', userId)
      .eq('platform', platform)
      .order('created_at', { ascending: true })
      .limit(OWNER_SAMPLE)
    if (ownerError) {
      console.error('[sync] owner read error:', ownerError)
      return NextResponse.json({ error: 'Failed to read account' }, { status: 500 })
    }
    if (!accountMayHold(Array.isArray(earliest) ? earliest : [], platform, username)) {
      if (!sessionToken) return NextResponse.json({ error: NOT_YOUR_USERNAME }, { status: 403 })
      accountUserId = null
    }
  }

  const batchOf = accountUserId ? batchKey(accountUserId, accountId ?? platform) : null
  const following = (jobId: string, gameCount: number) => {
    const res = NextResponse.json({
      jobId,
      gameCount,
      authed: !!accountUserId,
      ...(userId && !accountUserId ? { foreign: true } : {}),
      alreadyRunning: true,
      estimatedMinutes: estimatedMinutes(gameCount),
    })
    if (accountUserId && accountId) res.cookies.set(activeCookie(accountId))
    return res
  }
  let running = batchOf ? await lookFor(batchOf) : { found: null, seen: '' }
  if (running.found) return following(running.found.held.jobId, running.found.held.gameCount)

  type AnyGame = SyncedGame | LichessSyncedGame

  let ratingsOf: Array<number | null>
  let gameCount: number
  let newGames: number
  let reportIds: string[] = []
  let guestGames: AnyGame[] | null = null
  let libraryIds: string[] = []
  if (accountUserId) {
    let batch: LibraryBatch
    try {
      batch = await batchFromLibrary({
        supabase,
        redis,
        userId: accountUserId,
        platform,
        username,
        accountId,
        batchSize,
        filter: timeControlFilter,
        older,
        deadline: startedAt + IMPORT_BUDGET_MS,
      })
    } catch (err) {
      console.error('[sync] library import error:', err)
      return NextResponse.json({ error: 'Failed to save games' }, { status: 500 })
    }
    if (batch.games.length === 0) {
      if (batch.fetchError) return fetchErrorResponse(platform, batch.fetchError)
      if (batch.cut) return NextResponse.json({ error: 'no_recent_rapid_blitz_games' }, { status: 422 })
      if (older && await libraryHasGames(supabase, accountUserId, accountId)) {
        return NextResponse.json({ error: ALL_GAMES_ANALYSED }, { status: 422 })
      }
      return NextResponse.json({ error: noGamesCode(timeControlFilter) }, { status: 422 })
    }
    ratingsOf = batch.games.map((g) => g.user_rating_at_time)
    reportIds = batch.games.map((g) => g.id)
    const fresh = batch.games.filter((g) => !g.is_analyzed).map((g) => g.id)
    newGames = fresh.length
    libraryIds = fresh.length > 0 ? fresh : reportIds
    gameCount = libraryIds.length
  } else {
    let games: AnyGame[]
    try {
      if (platform === 'chess_com') {
        games = await fetchChessComGames(username, batchSize, timeControlFilter)
      } else if (platform === 'lichess') {
        games = await fetchLichessGames(username, batchSize, timeControlFilter)
      } else {
        return NextResponse.json({ error: 'Invalid platform' }, { status: 400 })
      }
    } catch (err: unknown) {
      return fetchErrorResponse(platform, err as Error & { status?: number; code?: string })
    }

    if (games.length === 0) {
      return NextResponse.json({ error: noGamesCode(timeControlFilter) }, { status: 422 })
    }

    guestGames = games
    ratingsOf = games.map((g) => g.user_rating_at_time)
    gameCount = newGames = games.length
  }

  const jobId = crypto.randomUUID()

  const ratings = ratingsOf
    .filter((r): r is number => typeof r === 'number' && r > 0)
  const avgRating = ratings.length > 0 ? ratings.reduce((a, b) => a + b, 0) / ratings.length : null
  const autoCalibration =
    avgRating === null ? 2 : avgRating < 800 ? 0 : avgRating < 1200 ? 1 : avgRating < 1500 ? 2 : avgRating < 1800 ? 3 : 4
  const effectiveCalibration = calibrationLevel ?? autoCalibration

  let finalCalibration = effectiveCalibration
  if (userId && calibrationLevel === undefined) {
    const { data: prof } = await supabase
      .from('profiles')
      .select('preferred_calibration_override')
      .eq('id', userId)
      .maybeSingle()
    if (prof?.preferred_calibration_override !== null && prof?.preferred_calibration_override !== undefined) {
      finalCalibration = prof.preferred_calibration_override
    }
  }

  if (accountUserId && newGames === 0) {
    const { data: reports } = await supabase
      .from('batch_reports')
      .select('id, game_ids')
      .eq('user_id', accountUserId)
      .eq('calibration_level_used', finalCalibration)
      .order('generated_at', { ascending: false })
      .limit(30)
    const reportId = sameGamesReport(Array.isArray(reports) ? reports : [], reportIds)
    if (reportId) {
      const res = NextResponse.json({ reportId })
      if (accountId) res.cookies.set(activeCookie(accountId))
      return res
    }
  }

  const shareKey = guestGames ? guestShareKey(sameReport(platform, username, finalCalibration, guestGames)) : null
  const followGuest = async ({ held, state }: Found) => {
    await shareGuestResult(redis, sessionToken!, held.token)
    if (state === 'running') return following(held.jobId, held.gameCount)
    await redis.set(
      `job:${jobId}`,
      JSON.stringify({ status: 'complete', progress: 100, gameCount: held.gameCount, stage: 4, stageDetail: 'Done!' }),
      { ex: QUEUED_STATUS_TTL_S }
    )
    return following(jobId, held.gameCount)
  }
  if (shareKey) {
    running = await lookFor(shareKey)
    if (running.found) {
      try {
        return await followGuest(running.found)
      } catch (err) {
        console.error('[sync] could not share a report, analysing again:', err)
      }
    }
  }

  const caller = userId ? { userId, confirmed } : { headers: req.headers }
  const day = await checkLimits(newAnalysisChecks(caller, newGames))
  if (asksForEmail(day)) return NextResponse.json({ error: CONFIRM_EMAIL_CODE }, { status: 403 })
  if (!day.allowed) return tooManyRequests(day)

  const key = (shareKey ?? batchOf)!
  try {
    const held = { jobId, token: guestGames ? sessionToken! : '', gameCount, at: Date.now() }
    if (!(await takeRunning(redis, key, running.seen, held, guestGames ? SHARE_TTL_S : RUNNING_TTL_S))) {
      const { found } = await findRunning(redis, key)
      if (found) return guestGames ? await followGuest(found) : following(found.held.jobId, found.held.gameCount)
    }
  } catch (err) {
    console.error('[sync] running analysis not marked:', err)
  }
  const letGo = () => redis.del(key).catch(() => {})

  if (guestGames) {
    try {
      await redis.set(
        `guest:${sessionToken}:games`,
        JSON.stringify(guestGames),
        { ex: 7 * 24 * 3600 }
      )
    } catch (err) {
      console.error('[sync] redis guest save error:', err)
      await letGo()
      return NextResponse.json({ error: 'Failed to store guest games' }, { status: 500 })
    }
  }

  try {
    await redis.lpush(
      'analysis:queue',
      JSON.stringify({
        jobId,
        username,
        platform,
        batchSize,
        calibrationLevel: finalCalibration,
        userId: accountUserId ?? null,
        caller: callerKey(caller),
        ...(guestGames ? { reuseKey: reuseKey(platform, username, finalCalibration) } : {}),
        ...(accountUserId && accountId ? { accountId } : {}),
        ...(accountUserId ? { gameIds: reportIds } : {}),
        sessionToken: sessionToken ?? null,
        gameCount: newGames,
        queuedAt: new Date().toISOString(),
      })
    )

    await redis.set(
      `job:${jobId}`,
      JSON.stringify({
        status: 'queued',
        progress: 0,
        gameCount,
        stage: 1,
        stageDetail: null,
      }),
      { ex: QUEUED_STATUS_TTL_S }
    )
  } catch (err) {
    console.error('[sync] redis error:', err)
    await letGo()
    return NextResponse.json({ error: 'Failed to queue analysis job' }, { status: 500 })
  }

  if (libraryIds.length > 0) {
    await redis.set(batchGameIdsKey(jobId), JSON.stringify(libraryIds), { ex: BATCH_GAMES_TTL_S }).catch((err) => console.error('[sync] game ids not kept:', err))
  }
  await rememberBatchGames(jobId, gameCount, async () => guestGames ?? libraryGames(supabase, libraryIds))

  track(userId ? 'analysis_started' : 'guest_analysis_started', { userId, guestToken: userId ? null : sessionToken, props: { platform, game_count: gameCount, time_class: timeControlFilter, source: (raw as { source?: Source }).source } })

  const res = NextResponse.json({
    jobId,
    gameCount,
    authed: !!accountUserId,
    ...(userId && !accountUserId ? { foreign: true } : {}),
    estimatedMinutes: estimatedMinutes(gameCount),
    ...(accountUserId && newGames > 0 && reportIds.length > newGames ? { reused: reportIds.length - newGames } : {}),
  })
  if (accountUserId && accountId) res.cookies.set(activeCookie(accountId))
  return res
}
