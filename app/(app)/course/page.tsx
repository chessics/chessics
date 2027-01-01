import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import CoursePath from '@/components/course/CoursePath'
import { accountScope, scopeAccountId } from '@/lib/accounts/active'
import { loadCourse } from '@/lib/course/load'
import { pathPropsFromBuilt } from '@/lib/course/pages'
import { progressAccount } from '@/lib/course/progress'
import { readTries } from '@/lib/course/tries'
import { chaptersEnabled, courseCheckEnabled, reportV2Enabled } from '@/lib/flags'
import { createClient } from '@/lib/supabase/server'

export const metadata: Metadata = { title: 'Course', robots: { index: true, follow: true } }
export const dynamic = 'force-dynamic'

export default async function CoursePage() {
  if (!chaptersEnabled()) notFound()
  const supabase = await createClient()
  const {
    data: { session },
  } = await supabase.auth.getSession()
  if (!session) {
    return (
      <p className="text-sm" style={{ color: 'var(--text-muted)' }}>
        <Link href="/login">Sign in</Link> to see your course.
      </p>
    )
  }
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
        Your course didn&apos;t load. Refresh to try again.
      </p>
    )
  }
  return <CoursePath path={pathPropsFromBuilt(rows.built, tries && { rows: tries, now: Date.now() })} />
}
