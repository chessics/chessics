import { NextResponse, type NextRequest } from 'next/server'
import { accountScope, scopeAccountId } from '@/lib/accounts/active'
import { courseProgressEnabled } from '@/lib/flags'
import { isChapterKey, progressAccount, recordFinished } from '@/lib/course/progress'
import { checkLimits, RATE_LIMITS, tooManyRequests, userKey } from '@/lib/ratelimit'
import { createClient } from '@/lib/supabase/server'
import { NO_STORE_HEADERS } from '@/lib/training/position-payload'

export const dynamic = 'force-dynamic'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export async function POST(req: NextRequest) {
  if (!courseProgressEnabled()) return NextResponse.json({ error: 'not_found' }, { status: 404, headers: NO_STORE_HEADERS })
  const raw: unknown = await req.json().catch(() => null)
  const body = typeof raw === 'object' && raw !== null && !Array.isArray(raw) ? (raw as { chapter?: unknown; account?: unknown }) : {}
  const chapter = body.chapter
  const account = body.account
  if (!isChapterKey(chapter) || !(account === null || (typeof account === 'string' && UUID.test(account)))) {
    return NextResponse.json({ error: 'bad_request' }, { status: 400, headers: NO_STORE_HEADERS })
  }

  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'unauthorized' }, { status: 401, headers: NO_STORE_HEADERS })
  const limited = await checkLimits([{ rule: RATE_LIMITS.course, key: userKey(user.id) }])
  if (!limited.allowed) return tooManyRequests(limited, NO_STORE_HEADERS)

  const scope = await accountScope(supabase, user.id).catch(() => null)
  if (!scope) return NextResponse.json({ error: 'read_failed' }, { status: 500, headers: NO_STORE_HEADERS })
  const current = progressAccount(scopeAccountId(scope))
  if (current === undefined) return NextResponse.json({ error: 'no_active_account' }, { status: 409, headers: NO_STORE_HEADERS })
  if (current !== account) return NextResponse.json({ error: 'account_changed' }, { status: 409, headers: NO_STORE_HEADERS })
  const ok = await recordFinished(supabase, { userId: user.id, accountId: current, chapter })
  if (!ok) return NextResponse.json({ error: 'write_failed' }, { status: 500, headers: NO_STORE_HEADERS })
  return NextResponse.json({ ok: true }, { headers: NO_STORE_HEADERS })
}
