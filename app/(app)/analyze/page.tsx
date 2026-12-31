import type { Metadata } from 'next'
import { createClient } from '@/lib/supabase/server'
import SignedOut from '@/components/layout/SignedOut'
import AnalyzeForm, { type AnalyzeAccount } from '@/components/analyze/AnalyzeForm'
import { accountScope } from '@/lib/accounts/active'
import { onAccount } from '@/lib/accounts/rules'
import { accountOwners, analysedUpTo, takenByReport } from '@/lib/import/account'
import { MAX_BOARDS, waitingGame, type WaitingGame } from '@/lib/analyze/wall'
import { autoImportEnabled } from '@/lib/flags'
import { emailConfirmed } from '@/lib/auth/confirm-rule'
import { isUuid } from '@/lib/uuid'

export const metadata: Metadata = { title: 'Analyze games' }

export default async function AnalyzePage(
  props: { searchParams: Promise<{ error?: string; retryAt?: string; older?: string; game?: string }> }
) {
  const searchParams = await props.searchParams;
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
  const [scope, { data: profile }, { data: { user } }] = await Promise.all([
    accountScope(supabase, userId).catch((err) => {
      console.error('[analyze] linked accounts:', err)
      return null
    }),
    supabase
      .from('profiles')
      .select('preferred_calibration_override, calibration_level')
      .eq('id', userId)
      .maybeSingle(),
    supabase.auth.getUser(),
  ])

  let accounts: AnalyzeAccount[] = []
  let activeId: string | null = null
  if (scope?.scoped) {
    accounts = scope.accounts.map((a) => ({ id: a.id, platform: a.platform, username: a.username }))
    activeId = scope.active?.id ?? null
  } else {
    const owners = await accountOwners(supabase, userId).catch(() => (({}) as Awaited<ReturnType<typeof accountOwners>>))
    accounts = (['chess_com', 'lichess'] as const).flatMap((platform) => {
        const username = owners[platform]
        return username ? [{ id: platform, platform, username }] : []
      })
    activeId = accounts[0]?.id ?? null
  }

  const older = searchParams.older === '1'
  const waiting: Record<string, number> = {}
  const upNext: Record<string, WaitingGame[]> = {}
  await Promise.all(
    accounts.map(async (a) => {
      const accountId = scope?.scoped ? a.id : undefined
      const upTo = older ? await analysedUpTo(supabase, userId, a.platform, accountId).catch(() => undefined) : null
      if (upTo === undefined) return
      const all = onAccount(
        supabase
          .from('games')
          .select('id, opponent_username, result, played_at, time_control, user_color, is_analyzed', { count: 'exact' })
          .eq('user_id', userId)
          .eq('platform', a.platform),
        accountId
      )
      const { data, count, error } = await takenByReport(all, older, upTo).limit(MAX_BOARDS)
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
        key={older ? 'older' : 'newest'}
        accounts={accounts}
        activeId={activeId}
        linked={!!scope?.scoped}
        waiting={waiting}
        upNext={upNext}
        older={older}
        live={autoImportEnabled() && !older}
        calibrationLevel={calibrationLevel}
        errorCode={typeof searchParams.error === 'string' ? searchParams.error : null}
        retryAt={typeof searchParams.retryAt === 'string' ? searchParams.retryAt : null}
        email={session.user.email ?? ''}
        confirmed={emailConfirmed(user)}
        askedGame={typeof searchParams.game === 'string' && isUuid(searchParams.game) ? searchParams.game : null}
      />
    </div>
  )
}
