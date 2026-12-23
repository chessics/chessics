import type { Metadata } from 'next'
import { notFound, redirect } from 'next/navigation'
import LandingSquareStudy from '@/components/course/LandingSquareStudy'
import { accountScope, scopeAccountId } from '@/lib/accounts/active'
import { loadCourse } from '@/lib/course/load'
import { courseLesson, lessonProps } from '@/lib/course/landing-lesson'
import { progressAccount } from '@/lib/course/progress'
import { chaptersEnabled, courseCheckEnabled, reportV2Enabled } from '@/lib/flags'
import { createClient } from '@/lib/supabase/server'
import { sealTry, tryRefKey } from '@/lib/course/try-ref'

const MOVED = 'a-piece-you-just-moved'

export const metadata: Metadata = { title: 'A piece you just moved' }
export const dynamic = 'force-dynamic'

export default async function LandingSquarePage() {
  if (!chaptersEnabled()) notFound()
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) redirect('/course')
  const scope = await accountScope(supabase, user.id).catch(() => null)
  const check = courseCheckEnabled() && scope !== null && progressAccount(scopeAccountId(scope)) !== undefined
  const rows = scope ? await loadCourse({ supabase, userId: user.id, accountId: scopeAccountId(scope), withholdReportBoards: reportV2Enabled(), withSaves: check }) : null
  const key = tryRefKey()
  if (!rows || !key) {
    return (
      <p className="text-sm" style={{ color: 'var(--text-muted)' }}>
        This lesson didn&apos;t load. Refresh to try again.
      </p>
    )
  }
  const pick = courseLesson(rows.built.course)
  if (!pick) {
    return (
      <p className="text-sm" style={{ color: 'var(--text-muted)' }}>
        Not enough of your own positions for this lesson yet.
      </p>
    )
  }
  const userId = user.id
  const open = rows.built.course.chapters.some(c => c.slug === MOVED && c.open)
  return <LandingSquareStudy lesson={lessonProps(pick, t => sealTry(key, userId, t))} checkUrl="/api/course/landing" chapterHref={open ? `/course/${MOVED}` : undefined} />
}
