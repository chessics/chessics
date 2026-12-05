import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import CoursePath from '@/components/course/CoursePath'
import { accountScope, scopeAccountId } from '@/lib/accounts/active'
import { readCourse } from '@/lib/course/load'
import { coursePathProps } from '@/lib/course/pages'
import { chaptersEnabled, reportV2Enabled } from '@/lib/flags'
import { createClient } from '@/lib/supabase/server'

export const metadata: Metadata = { title: 'Course' }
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
  const rows = scope ? await readCourse({ supabase, userId: session.user.id, accountId: scopeAccountId(scope) }) : null
  if (!rows) {
    return (
      <p className="text-sm" style={{ color: 'var(--text-muted)' }}>
        Your course didn&apos;t load. Refresh to try again.
      </p>
    )
  }
  return <CoursePath path={coursePathProps(rows, { withholdReportBoards: reportV2Enabled() })} />
}
