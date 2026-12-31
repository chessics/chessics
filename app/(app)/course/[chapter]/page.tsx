import type { Metadata } from 'next'
import { notFound, redirect } from 'next/navigation'
import ChapterStudy from '@/components/course/ChapterStudy'
import { accountScope, scopeAccountId } from '@/lib/accounts/active'
import { loadCourse } from '@/lib/course/load'
import { chapterBySlug } from '@/lib/course/course'
import { chapterPropsFromBuilt } from '@/lib/course/pages'
import { stepFrom } from '@/lib/course/steps-names'
import { chaptersEnabled, courseCheckEnabled, courseProgressEnabled, reportV2Enabled } from '@/lib/flags'
import { progressAccount, readFinishedAt } from '@/lib/course/progress'
import { readTries, sealFinish } from '@/lib/course/tries'
import { createClient } from '@/lib/supabase/server'
import { sealTry, tryRefKey } from '@/lib/course/try-ref'

export const dynamic = 'force-dynamic'

export async function generateMetadata(props: { params: Promise<{ chapter: string }> }): Promise<Metadata> {
  const params = await props.params;
  return { title: chapterBySlug(params.chapter)?.title ?? 'Course' }
}

export default async function ChapterPage(
  props0: { params: Promise<{ chapter: string }>; searchParams?: Promise<{ step?: string }> }
) {
  const searchParams = await props0.searchParams;
  const params = await props0.params;
  if (!chaptersEnabled() || !chapterBySlug(params.chapter)) notFound()
  const supabase = await createClient()
  const {
    data: { session },
  } = await supabase.auth.getSession()
  if (!session) redirect('/course')
  const scope = await accountScope(supabase, session.user.id).catch(() => null)
  const account = scope ? progressAccount(scopeAccountId(scope)) : undefined
  const check = courseCheckEnabled() && account !== undefined
  const [rows, tries] = await Promise.all([
    scope
      ? loadCourse({ supabase, userId: session.user.id, accountId: scopeAccountId(scope), withholdReportBoards: reportV2Enabled(), withSaves: check })
      : null,
    check ? readTries(supabase, session.user.id, account) : undefined,
  ])
  if (!rows || tries === null) {
    return (
      <p className="text-sm" style={{ color: 'var(--text-muted)' }}>
        This chapter didn&apos;t load. Refresh to try again.
      </p>
    )
  }
  const progress = !check && courseProgressEnabled() && account !== undefined
  const stored = progress
    ? await readFinishedAt(supabase, session.user.id, account, chapterBySlug(params.chapter)!.key).catch(() => 'failed' as const)
    : null
  const finishedAt = stored === 'failed' ? null : stored
  const key = tryRefKey()
  if (!key) {
    console.error('[course] no key for try references')
    return (
      <p className="text-sm" style={{ color: 'var(--text-muted)' }}>
        This chapter didn&apos;t load. Refresh to try again.
      </p>
    )
  }
  const userId = session.user.id
  const props = chapterPropsFromBuilt(rows.games, rows.built, params.chapter, Date.now(), finishedAt, t => sealTry(key, userId, t),
    tries && account !== undefined ? { rows: tries, seal: t => sealFinish(key, userId, { ...t, account }) } : undefined)
  if (!props) redirect('/course')
  return (
    <ChapterStudy
      steps={props.steps}
      games={props.games}
      next={props.next}
      checkUrl="/api/course/check"
      finishUrl="/api/course/try"
      lesson={props.lesson ? '/course/landing-square' : undefined}
      at={stepFrom(searchParams?.step)}
      progress={progress && account !== undefined && finishedAt === null && stored !== 'failed' ? { url: '/api/course/progress', account } : undefined}
    />
  )
}
