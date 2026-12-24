import type { Metadata } from 'next'
import { createClient } from '@/lib/supabase/server'
import SignedOut from '@/components/layout/SignedOut'
import AnalyzeForm, { type AnalyzeAccount } from '@/components/analyze/AnalyzeForm'
import { accountScope } from '@/lib/accounts/active'
import { onAccount } from '@/lib/accounts/rules'
import { accountOwners } from '@/lib/import/account'
import { MAX_BOARDS, waitingGame, type WaitingGame } from '@/lib/analyze/wall'
import { autoImportEnabled } from '@/lib/flags'

export const metadata: Metadata = { title: 'Analyze games' }

export default async function AnalyzePage({ searchParams }: { searchParams: { error?: string; retryAt?: string } }) {
  const supabase = await createClient()
  const {
    data: { session },
  } = await supabase.auth.getSession()

  if (!session) {
    return (
      <div className="collection-page">
        <h1 className="collection-heading editorial-title">Analyze games</h1>
        <SignedOut line="Sign in to analyze more of your games." />
      </div>
    )
  }

  const userId = session.user.id
  const [scope, { data: profile }] = await Promise.all([
    accountScope(supabase, userId).catch((err) => {
      console.error('[analyze] linked accounts:', err)
      return null
    }),
    supabase
      .from('profiles')
      .select('preferred_calibration_override, calibration_level')
      .eq('id', userId)
      .maybeSingle(),
  ])

  let accounts: AnalyzeAccount[] = []
  let activeId: string | null = null
  if (scope?.scoped) {
    accounts = scope.accounts.map((a) => ({ id: a.id, platform: a.platform, username: a.username }))
    activeId = scope.active?.id ?? null
  } else {
    const owners = await accountOwners(supabase, userId).catch(() => ({}) as Awaited<ReturnType<typeof accountOwners>>)
    accounts = (['chess_com', 'lichess'] as const).flatMap((platform) => {
        const username = owners[platform]
        return username ? [{ id: platform, platform, username }] : []
      })
    activeId = accounts[0]?.id ?? null
  }

  const waiting: Record<string, number> = {}
  const upNext: Record<string, WaitingGame[]> = {}
  await Promise.all(
    accounts.map(async (a) => {
      const base = supabase
        .from('games')
        .select('id, opponent_username, result, played_at, time_control, user_color', { count: 'exact' })
        .eq('user_id', userId)
        .eq('is_analyzed', false)
      const query = scope?.scoped ? onAccount(base, a.id) : base.eq('platform', a.platform)
      const { data, count, error } = await query.order('played_at', { ascending: false }).limit(MAX_BOARDS)
      if (error) return
      if (typeof count === 'number') waiting[a.id] = count
      upNext[a.id] = ((data ?? []) as Parameters<typeof waitingGame>[0][]).map(waitingGame)
    })
  )

  const calibrationLevel =
    (profile?.preferred_calibration_override as number | null | undefined) ??
    (profile?.calibration_level as number | null | undefined) ??
    2

  return (
    <div className="collection-page analyze-page">
      <AnalyzeForm
        accounts={accounts}
        activeId={activeId}
        linked={!!scope?.scoped}
        waiting={waiting}
        upNext={upNext}
        live={autoImportEnabled()}
        calibrationLevel={calibrationLevel}
        errorCode={typeof searchParams.error === 'string' ? searchParams.error : null}
        retryAt={typeof searchParams.retryAt === 'string' ? searchParams.retryAt : null}
      />
    </div>
  )
}
