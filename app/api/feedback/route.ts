import { NextResponse, type NextRequest } from 'next/server'
import { sendFeedbackEmail } from '@/lib/feedback/email'
import { MAX_BODY, readMessage } from '@/lib/feedback/message'
import { checkLimits, ipKey, RATE_LIMITS, SITE_KEY, tooManyRequests, userKey } from '@/lib/ratelimit'
import { createClient } from '@/lib/supabase/server'
import { createServiceClient } from '@/lib/supabase/service'

export const maxDuration = 20

const refuse = (error: string, status: number) => NextResponse.json({ error }, { status })

export async function POST(req: NextRequest) {
  if (req.headers.get('sec-fetch-site') === 'cross-site') return refuse('forbidden', 403)
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  const key = user ? userKey(user.id) : ipKey(req.headers)
  const limit = await checkLimits([{ rule: user ? RATE_LIMITS.feedbackUser : RATE_LIMITS.feedbackGuest, key }])
  if (!limit.allowed) return tooManyRequests(limit)

  const raw = await req.text().catch(() => '')
  if (raw.length > MAX_BODY) return refuse('too_large', 413)
  let body: unknown
  try { body = JSON.parse(raw) } catch { body = null }
  if (typeof body !== 'object' || body === null || Array.isArray(body)) return refuse('invalid', 400)
  const note = readMessage(body as Record<string, unknown>)
  if ('refused' in note) return refuse(note.refused, 400)
  const day = await checkLimits([
    { rule: user ? RATE_LIMITS.feedbackUserDay : RATE_LIMITS.feedbackGuestDay, key },
    { rule: RATE_LIMITS.feedbackAll, key: SITE_KEY },
  ])
  if (!day.allowed) return tooManyRequests(day)

  const pictureLeftOut = note.screenshot !== null && !(user && (await checkLimits([
    { rule: RATE_LIMITS.feedbackPicturesUser, key: userKey(user.id) },
    { rule: RATE_LIMITS.feedbackPicturesAll, key: SITE_KEY },
  ])).allowed)
  if (pictureLeftOut) note.screenshot = null

  const browser = req.headers.get('user-agent')?.slice(0, 300) ?? null
  const version = process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7) ?? null
  const [saved, sent] = await Promise.all([
    save({ user_id: user?.id ?? null, ...note, browser, version }),
    checkLimits([{ rule: RATE_LIMITS.feedbackEmails, key: SITE_KEY }]).then((room) =>
      room.allowed && sendFeedbackEmail(note, { userId: user?.id ?? null, replyTo: note.email ?? user?.email ?? null, browser, version })),
  ])
  return saved || sent ? NextResponse.json({ ok: true, pictureLeftOut }) : refuse('try_again', 503)
}

async function save(row: Record<string, unknown>): Promise<boolean> {
  try {
    const { error } = await createServiceClient().from('feedback').insert(row)
    if (error) console.error('[feedback] not saved (is migration 026 applied?):', error.message)
    return !error
  } catch (err) {
    console.error('[feedback] not saved:', err instanceof Error ? err.message : err)
    return false
  }
}
