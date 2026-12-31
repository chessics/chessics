import { notFound } from 'next/navigation'
import { headers } from 'next/headers'
import { createClient } from '@/lib/supabase/server'
import { createServiceClient } from '@/lib/supabase/service'
import { isStatsOwner } from '@/lib/stats/owner'
import { loadStats, type StatsClient } from '@/lib/stats/load'
import StatsView from '@/components/stats/StatsView'

export const dynamic = 'force-dynamic'
export const revalidate = 0
export const maxDuration = 30

async function readerZone(): Promise<string | null> {
  try {
    return (await headers()).get('x-vercel-ip-timezone')
  } catch {
    return null
  }
}

export default async function StatsPage() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!isStatsOwner(user?.id)) notFound()

  const data = await loadStats(createServiceClient() as unknown as StatsClient, Date.now(), await readerZone())

  return (
    <main className="min-h-screen px-4 pt-10 pb-20 sm:px-10 sm:pt-14" style={{ background: 'var(--bg)' }}>
      <StatsView data={data} />
    </main>
  )
}
