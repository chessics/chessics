import type { Metadata } from 'next'
import { createClient } from '@/lib/supabase/server'
import { allRows } from '@/lib/supabase/row-cap'
import GameLibrary from '@/components/games/library/GameLibrary'
import { autoImportEnabled, linkedAccountsEnabled, playerLookupEnabled } from '@/lib/flags'
import PlayerLookupButton from '@/components/games/PlayerLookupButton'
import SignedOut from '@/components/layout/SignedOut'
import { accountScope, scopeAccountId } from '@/lib/accounts/active'
import AccountSwitcher from '@/components/accounts/AccountSwitcher'
import LoadFailed from '@/components/layout/LoadFailed'
import { gamesWithAccuracy, type LibraryGame } from '@/lib/games/read-accuracy'
import { exampleReplay } from '@/lib/games/read-replay'
import { withAccuracy, type AccuracyEmbed } from '@/lib/games/accuracy'

type GameListRow = LibraryGame & AccuracyEmbed & { account_id?: string | null }

export const metadata: Metadata = { title: 'Games' }

export default async function GamesPage() {
  const supabase = await createClient()
  const {
    data: { session },
  } = await supabase.auth.getSession()

  if (!session) {
    return (
      <div className="collection-page">
        <h1 className="collection-heading editorial-title">
          Game library
        </h1>
        <SignedOut line="Sign in to see your games." />
      </div>
    )
  }

  const userId = session.user.id

  const [scope, read] = await Promise.all([
    accountScope(supabase, userId).catch((err) => {
      console.error('[games] linked accounts:', err)
      return null
    }),
    allRows<GameListRow>((from, to) =>
      gamesWithAccuracy(supabase, 'list', linkedAccountsEnabled()).eq('user_id', userId)
        .order('played_at', { ascending: false })
        .order('id', { ascending: true })
        .range(from, to)
        .returns<GameListRow[]>()
    ),
  ])
  const accountId = scope ? scopeAccountId(scope) : null
  const error = scope === null ? { message: 'linked accounts read failed' } : read.error

  const flatGames = read.data
    .filter((g) => accountId === undefined || (accountId !== null && g.account_id === accountId))
    .map((g) => { const row = { ...g }; delete row.account_id; return withAccuracy(row) })

  if (error) {
    return (
      <div className="collection-page">
        <h1 className="collection-heading editorial-title">Game library</h1>
        <LoadFailed what="Your games" href="/games" />
      </div>
    )
  }

  return (
    <div className="collection-page library-page">
      <GameLibrary
        key={scope?.scoped && scope.accounts.length > 1 ? scope.active?.id ?? 'none' : 'library'}
        account={scope?.scoped && scope.accounts.length > 1 ? scope.active?.id : undefined}
        example={flatGames.length ? null : exampleReplay()}
        games={flatGames}
        live={autoImportEnabled()}
        now={Date.now()}
        lookup={playerLookupEnabled() ? <PlayerLookupButton /> : null}
        switcher={
          scope?.scoped && scope.accounts.length > 1 ? (
            <AccountSwitcher
              accounts={scope.accounts.map(({ id, platform, username }) => ({ id, platform, username }))}
              activeId={scope.active?.id ?? null}
            />
          ) : null
        }
      />
    </div>
  )
}
