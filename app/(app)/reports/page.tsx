import type { Metadata } from 'next'
import { createClient } from '@/lib/supabase/server'
import { earlyUser } from '@/lib/supabase/early-user'
import ReportsView from '@/components/reports/ReportsView'
import { loadReportsPage } from '@/lib/workbench/reports-page'
import { reportV2Enabled } from '@/lib/flags'
import { isUuid } from '@/lib/uuid'

export const metadata: Metadata = { title: 'Reports' }

export default async function ReportsPage(props: { searchParams: Promise<{ report?: string | string[] }> }) {
  const searchParams = await props.searchParams;
  const supabase = await createClient()
  const { userId, verified, confirmed } = await earlyUser(supabase)
  const asked = searchParams.report
  const shown = typeof asked === 'string' && isUuid(asked) ? asked : null
  const pageRead = userId ? loadReportsPage(supabase, userId, { verified, shown }) : null
  pageRead?.catch(() => undefined)
  const page = (await confirmed) ? await pageRead : null

  return <ReportsView report={page?.report ?? null} lines={page?.lines} reportV2={reportV2Enabled()} />
}
