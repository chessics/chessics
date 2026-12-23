import { randomUUID } from 'node:crypto'
import type { Metadata } from 'next'
import { earlyNextSrc } from '@/lib/training/early-next'
import TrainingSession from '@/components/training/TrainingSession'
import GuestTransferRetry from '@/components/auth/GuestTransferRetry'
import { createClient } from '@/lib/supabase/server'

export const metadata: Metadata = { title: 'Train' }

export const dynamic = 'force-dynamic'

export default async function TrainPage() {
  const supabase = await createClient()
  const {
    data: { session },
  } = await supabase.auth.getSession()

  return (
    <>
      <GuestTransferRetry signedIn={!!session} />
      {session && <script async src={earlyNextSrc(randomUUID())} />}
      <TrainingSession mode="live" signedIn={!!session} />
    </>
  )
}
