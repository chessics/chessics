import type { Metadata } from 'next'
import { createClient } from '@/lib/supabase/server'
import { earlyUser } from '@/lib/supabase/early-user'
import ReportsView from '@/components/reports/ReportsView'
import { loadWorkbenchReport } from '@/lib/workbench/load'
import { reportV2Enabled } from '@/lib/flags'

export const metadata: Metadata = { title: 'Reports' }

export default async function ReportsPage() {
  const supabase = await createClient()
  const { userId, verified, confirmed } = await earlyUser(supabase)
  const reportRead = userId ? loadWorkbenchReport(supabase, userId, { verified }) : null
  reportRead?.catch(() => undefined)
  const report = (await confirmed) ? await reportRead : null

  return <ReportsView report={report} reportV2={reportV2Enabled()} />
}
