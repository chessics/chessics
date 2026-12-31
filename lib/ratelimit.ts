import { Ratelimit } from '@upstash/ratelimit'
import { Redis } from '@upstash/redis'
import { NextResponse } from 'next/server'
import { guestKey } from '@/lib/analytics/events'
import { DAILY_CAP_CODE, GUEST_CAP_CODE, limitMessage, OWN_LIMIT_CODE, TOO_MANY_REQUESTS_CODE, TOO_MANY_REQUESTS_MESSAGE } from '@/lib/ratelimit-message'

export type Window = `${number} ${'s' | 'm' | 'h' | 'd'}`

export interface RateRule {
  readonly name: string
  readonly requests: number
  readonly window: Window
}

export const RATE_LIMITS = {
  guestAnalysis: { name: 'analysis-guest', requests: 10, window: '1 h' },
  userAnalysis: { name: 'analysis-user', requests: 20, window: '1 h' },
  gameAnalysis: { name: 'analysis-game', requests: 30, window: '1 h' },
  allAnalyses: { name: 'analysis-all', requests: 1000, window: '1 d' },
  guestAnalyses: { name: 'analysis-all-guests', requests: 800, window: '1 d' },
  guestDay: { name: 'analysis-guest-day', requests: 40, window: '1 d' },
  userDay: { name: 'analysis-user-day', requests: 100, window: '1 d' },
  userGamesDay: { name: 'analysis-user-games-day', requests: 400, window: '1 d' },
  unconfirmedGamesDay: { name: 'analysis-unconfirmed-games-day', requests: 50, window: '1 d' },
  emailCode: { name: 'email-code', requests: 1, window: '45 s' },
  emailCodeDay: { name: 'email-code-day', requests: 10, window: '1 d' },
  emailCodesAll: { name: 'email-codes-all', requests: 60, window: '1 d' },
  emailCodeTry: { name: 'email-code-try', requests: 20, window: '10 m' },
  commit: { name: 'commit', requests: 60, window: '1 m' },
  course: { name: 'course', requests: 60, window: '1 m' },
  engineCheck: { name: 'engine-check', requests: 10, window: '1 m' },
  gameImport: { name: 'import', requests: 90, window: '1 h' },
  playerLookup: { name: 'player-lookup', requests: 30, window: '1 h' },
  transfer: { name: 'transfer', requests: 10, window: '10 m' },
  accountLink: { name: 'account-link', requests: 20, window: '1 h' },
  playMove: { name: 'play-move', requests: 120, window: '1 m' },
  playEnd: { name: 'play-end', requests: 30, window: '1 m' },
  shareCreate: { name: 'share-create', requests: 30, window: '1 h' },
  shareCommit: { name: 'share-commit', requests: 30, window: '1 m' },
  settingsSave: { name: 'settings-save', requests: 60, window: '1 m' },
  accountSecurity: { name: 'account-security', requests: 8, window: '15 m' },
  resetEmail: { name: 'reset-email', requests: 1, window: '1 m' },
  resetCaller: { name: 'reset-caller', requests: 10, window: '1 h' },
  dataExport: { name: 'data-export', requests: 10, window: '1 h' },
  feedbackGuest: { name: 'feedback-guest', requests: 5, window: '1 h' },
  feedbackUser: { name: 'feedback-user', requests: 20, window: '1 h' },
  feedbackGuestDay: { name: 'feedback-guest-day', requests: 10, window: '1 d' },
  feedbackUserDay: { name: 'feedback-user-day', requests: 30, window: '1 d' },
  feedbackAll: { name: 'feedback-all', requests: 300, window: '1 d' },
  feedbackPicturesUser: { name: 'feedback-pictures-user', requests: 5, window: '1 d' },
  feedbackPicturesAll: { name: 'feedback-pictures-all', requests: 50, window: '1 d' },
  feedbackEmails: { name: 'feedback-emails', requests: 40, window: '1 d' },
} as const satisfies Record<string, RateRule>

export const LIMITER_TIMEOUT_MS = 1000

export interface LimitCheck {
  rule: RateRule
  key: string
  cost?: number
}

export type LimitResult = { allowed: true } | { allowed: false; ruleName: string; retryAfterSeconds: number }

interface Limiter {
  limit(key: string, opts?: { rate: number }): Promise<{ success: boolean; reset: number; reason?: string }>
}

const limiters = new Map<string, Limiter>()
let warnedUnconfigured = false

function limiterFor(rule: RateRule, env: Record<string, string | undefined>): Limiter | null {
  const url = env.UPSTASH_REDIS_REST_URL
  const token = env.UPSTASH_REDIS_REST_TOKEN
  if (!url || !token) {
    if (!warnedUnconfigured) console.error('[ratelimit] Redis is not configured; requests are not limited')
    warnedUnconfigured = true
    return null
  }
  let limiter = limiters.get(rule.name)
  if (!limiter) {
    limiter = new Ratelimit({
      redis: new Redis({ url, token }),
      limiter: Ratelimit.slidingWindow(rule.requests, rule.window),
      prefix: `ratelimit:${rule.name}`,
      timeout: LIMITER_TIMEOUT_MS,
      analytics: false,
    })
    limiters.set(rule.name, limiter)
  }
  return limiter
}

export async function checkLimits(
  checks: readonly LimitCheck[],
  now: () => number = Date.now,
  env: Record<string, string | undefined> = process.env
): Promise<LimitResult> {
  for (const { rule, key, cost } of checks) {
    const limiter = limiterFor(rule, env)
    if (!limiter) return { allowed: true }
    let result: Awaited<ReturnType<Limiter['limit']>>
    try {
      result = cost === undefined ? await limiter.limit(key) : await limiter.limit(key, { rate: cost })
    } catch (err) {
      console.error(`[ratelimit] ${rule.name}: Redis unreachable, allowing the request:`, err)
      continue
    }
    if (result.reason === 'timeout') {
      console.error(`[ratelimit] ${rule.name}: Redis timed out, allowing the request`)
      continue
    }
    if (!result.success) {
      return { allowed: false, ruleName: rule.name, retryAfterSeconds: Math.max(1, Math.ceil((result.reset - now()) / 1000)) }
    }
  }
  return { allowed: true }
}

export function clientIp(headers: Headers): string {
  const first = headers.get('x-forwarded-for')?.split(',')[0]?.trim()
  if (first) return first
  return headers.get('x-real-ip')?.trim() || 'unknown'
}

export function userKey(userId: string): string {
  return `user:${userId}`
}

export function ipKey(headers: Headers): string {
  return `ip:${clientIp(headers)}`
}

export const SITE_KEY = 'all'

export function newAnalysisChecks(caller: { userId: string; confirmed?: boolean } | { headers: Headers }, games: number): LimitCheck[] {
  const site = { rule: RATE_LIMITS.allAnalyses, key: SITE_KEY }
  if ('userId' in caller) {
    const key = userKey(caller.userId)
    const day = games > 0 ? [
      ...(caller.confirmed === false ? [{ rule: RATE_LIMITS.unconfirmedGamesDay, key, cost: games }] : []),
      { rule: RATE_LIMITS.userGamesDay, key, cost: games },
    ] : []
    return [...day.slice(0, -1), { rule: RATE_LIMITS.userDay, key }, ...day.slice(-1), site]
  }
  return [{ rule: RATE_LIMITS.guestDay, key: ipKey(caller.headers) }, { rule: RATE_LIMITS.guestAnalyses, key: SITE_KEY }, site]
}

export function callerKey(caller: { userId: string } | { headers: Headers }): string {
  return 'userId' in caller ? `u:${caller.userId}` : `g:${guestKey(clientIp(caller.headers))}`
}

const LIMIT_CODES: Record<string, string> = {
  [RATE_LIMITS.allAnalyses.name]: DAILY_CAP_CODE,
  [RATE_LIMITS.guestAnalyses.name]: GUEST_CAP_CODE,
  [RATE_LIMITS.guestAnalysis.name]: OWN_LIMIT_CODE,
  [RATE_LIMITS.userAnalysis.name]: OWN_LIMIT_CODE,
  [RATE_LIMITS.gameAnalysis.name]: OWN_LIMIT_CODE,
  [RATE_LIMITS.guestDay.name]: OWN_LIMIT_CODE,
  [RATE_LIMITS.userDay.name]: OWN_LIMIT_CODE,
  [RATE_LIMITS.userGamesDay.name]: OWN_LIMIT_CODE,
}

export const asksForEmail = (result: LimitResult) => !result.allowed && result.ruleName === RATE_LIMITS.unconfirmedGamesDay.name

export function tooManyRequests(
  result: Extract<LimitResult, { allowed: false }>,
  headers: Record<string, string> = {}
): NextResponse {
  const code = LIMIT_CODES[result.ruleName]
  return NextResponse.json(
    code
      ? { error: code, message: limitMessage(code, result.retryAfterSeconds) }
      : { error: TOO_MANY_REQUESTS_CODE, message: TOO_MANY_REQUESTS_MESSAGE },
    { status: 429, headers: { ...headers, 'Retry-After': String(result.retryAfterSeconds) } }
  )
}

export function resetLimitersForTests(): void {
  limiters.clear()
  warnedUnconfigured = false
}
