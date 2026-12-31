import type { Metadata } from 'next'
import { createClient } from '@/lib/supabase/server'
import BatchReportSummary from '@/components/workbench/BatchReportSummary'
import GuestTransferRetry from '@/components/auth/GuestTransferRetry'
import AutoImport from '@/components/workbench/AutoImport'
import { autoImportEnabled, linkedAccountsEnabled, reportV2Enabled } from '@/lib/flags'
import SignedOut from '@/components/layout/SignedOut'
import LoadFailed from '@/components/layout/LoadFailed'
import { accountScope, scopeAccountId } from '@/lib/accounts/active'
import { cookies } from 'next/headers'
import { buildHome, readHome, startHomeReads, startedGames, HOME_SEEN_COOKIE, type HomeData } from '@/lib/home/load'
import { loadHomeReport } from '@/lib/workbench/load'
import { namedGroups } from '@/lib/report/named-groups'
import HomeView from '@/components/home/HomeView'

export const metadata: Metadata = { title: 'Home' }

async function lastSeen(): Promise<number | null> {
  try {
    const n = Number((await cookies()).get(HOME_SEEN_COOKIE)?.value)
    return Number.isFinite(n) && n > 0 ? n : null
  } catch {
    return null
  }
}

interface HomeReads {
  loadFailed: boolean
  home: HomeData | null
  hasReport: boolean
}

async function readSignedInHome(
  supabase: Awaited<ReturnType<typeof createClient>>, userId: string, verified?: PromiseLike<unknown>,
): Promise<HomeReads> {
  const now = Date.now()
  const scopeRead = accountScope(supabase, userId).catch((err) => {
    console.error('[workbench] linked accounts:', err)
    return null
  })
  const started = startHomeReads({ supabase, userId, scoped: linkedAccountsEnabled(), now })
  const reportRead = loadHomeReport(supabase, userId, { scope: scopeRead, verified, games: startedGames(started) })
  reportRead.catch(() => undefined)
  const scope = await scopeRead
  const homeRead =
    scope === null
      ? Promise.resolve(null)
      : readHome({
          supabase,
          userId,
          accountId: scopeAccountId(scope),
          accountName: scope.scoped ? scope.active?.username ?? null : null,
          now,
          started,
        }).catch((err) => {
          console.error('[workbench] home:', err)
          return null
        })
  const report = await reportRead
  const loadFailed = report.loadFailed
  const hasReport = !!report.latestBatch
  let home: HomeData | null = null

  const homeRows = !loadFailed && report.scope !== null ? await homeRead : null
  if (!loadFailed && report.scope !== null && homeRows) {
    const groups = namedGroups(report.recounted ?? report.latestBatch?.pattern_groups ?? [], reportV2Enabled()).sort((a, b) => b.score - a.score)
    const top = groups.find((g) => g.recurring) ?? null
    try {
      home = buildHome(homeRows, {
        accountName: report.scope.scoped ? report.scope.active?.username ?? null : null,
        headline: top && !(reportV2Enabled() && report.suddenGameIds?.length) ? { tag: top.tag, label: top.label, gameIds: top.gameIds ?? [] } : null,
        suddenGameIds: report.suddenGameIds,
        named: report.headline,
        batchId: report.latestBatch?.id ?? null,
        lastSeen: await lastSeen(),
        now,
      })
    } catch (err) {
      console.error('[workbench] home:', err)
    }
  }
  return { loadFailed, home, hasReport }
}

export default async function WorkbenchPage() {
  const supabase = await createClient()

  const {
    data: { session },
  } = await supabase.auth.getSession()
  const cookieUserId = session?.user.id ?? null
  const userRead = supabase.auth.getUser()
  const verified = userRead.then(({ data }) => {
    if (!data.user || data.user.id !== cookieUserId) throw new Error('the auth server did not confirm the session user')
  })
  verified.catch(() => undefined)
  const early = cookieUserId ? readSignedInHome(supabase, cookieUserId, verified) : null
  early?.catch(() => undefined)
  const {
    data: { user },
  } = await userRead

  let loadFailed = false
  let home: HomeData | null = null
  let hasReport = false

  if (user) {
    const reads = early && user.id === cookieUserId ? await early : await readSignedInHome(supabase, user.id)
    ;({ loadFailed, home, hasReport } = reads)
  }

  return (
    <div className="flex flex-col gap-6 max-w-screen-xl mx-auto w-full">
      <GuestTransferRetry signedIn={!!user} />
      <AutoImport signedIn={!!user} enabled={autoImportEnabled()} />
      <div>
        <h1 className="font-headline" style={{ color: 'var(--text)', fontSize: 30, lineHeight: 1.15 }}>
          {home?.name ?? 'Home'}
        </h1>
      </div>
      {!user ? (
        <SignedOut line="Sign in to see your games and your report." />
      ) : loadFailed ? (
        <LoadFailed what="Your report" href="/workbench" />
      ) : (
        <>
          {home && <HomeView data={home} />}
          {!hasReport && (
            <BatchReportSummary latestBatch={null} trajectories={{}} />
          )}
        </>
      )}
    </div>
  )
}
