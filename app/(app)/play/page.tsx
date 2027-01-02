import type { Metadata } from 'next'
import { notFound, redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import PlayOut from '@/components/play/PlayOut'
import StatusPage from '@/components/layout/StatusPage'
import { howItEnded } from '@/lib/review/moments'
import { engineKind, livePlayEnabled } from '@/lib/play/engine'
import { backLink, playHref } from '@/lib/play/links'
import { loadOwnGame } from '@/lib/play/load'
import { setupFromContext } from '@/lib/play/setup'

export const metadata: Metadata = { title: 'Play from here' }
export const dynamic = 'force-dynamic'

interface Props {
  searchParams: Promise<{ game?: string; ply?: string; from?: string }>
}

export default async function PlayPage(props: Props) {
  const searchParams = await props.searchParams
  if (!livePlayEnabled()) notFound()
  const gameId = String(searchParams.game ?? '')
  const ply = /^\d{1,4}$/.test(searchParams.ply ?? '') ? Number(searchParams.ply) : -1
  const from = typeof searchParams.from === 'string' ? searchParams.from : undefined
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) redirect(`/login?${new URLSearchParams({ next: playHref('live', gameId, ply, from as 'train') })}`)

  const loaded = await loadOwnGame(supabase, user.id, gameId, ply)
  if (!loaded.ok) {
    if (loaded.error === 'game_over') {
      return (
        <StatusPage frame="inset" headline="Nothing left to play" sentence="The game is already over in that position.">
          <a href={`/games/${encodeURIComponent(gameId)}/review`} className="text-sm underline underline-offset-4">
            Back to the review
          </a>
        </StatusPage>
      )
    }
    if (loaded.status === 500) throw new Error('play: game lookup failed')
    notFound()
  }

  const { context, row, lastSan } = loaded
  return (
    <PlayOut setup={setupFromContext(context, {
      mode: 'live',
      engine: engineKind(),
      result: howItEnded(row.result, row.pgn, lastSan),
      back: backLink('live', `/games/${encodeURIComponent(context.gameId)}/review`, ply, from),
    })} />
  )
}
