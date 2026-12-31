import { randomUUID } from 'node:crypto'
import type { Metadata } from 'next'
import { earlyNextSrc } from '@/lib/training/early-next'
import { reportParam } from '@/lib/training/report-scope'
import TrainingSession from '@/components/training/TrainingSession'
import GuestTransferRetry from '@/components/auth/GuestTransferRetry'
import { createClient } from '@/lib/supabase/server'

export const metadata: Metadata = { title: 'Train' }

export const dynamic = 'force-dynamic'

export default async function TrainPage(props: { searchParams?: Promise<{ report?: string | string[] }> }) {
  const searchParams = await props.searchParams;
  const report = reportParam(searchParams?.report)
  const supabase = await createClient()
  const {
    data: { session },
  } = await supabase.auth.getSession()

  return (
    <>
      <GuestTransferRetry signedIn={!!session} />
      {session && <script async src={earlyNextSrc(randomUUID(), report)} />}
      <TrainingSession mode="live" key={report ?? 'all'} report={report} signedIn={!!session} />
    </>
  )
}
