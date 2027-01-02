import { ownedPositions } from '@/lib/training/positions-db'
import type { Metadata } from 'next'
import { notFound, redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { earlyUser } from '@/lib/supabase/early-user'
import { reviewRecorderEnabled, reviewTheirReplyEnabled, reviewTryFirstEnabled } from '@/lib/flags'
import { loadRelatedBoards } from '@/lib/review/load-related-games'
import { loadGameReview } from '@/lib/review/load-game-review'
import { offerableReviewRow, reviewExerciseMove } from '@/lib/review/try-first'
import { POSITION_PUBLIC_SELECT, toPublicPosition, type PublicPositionRow } from '@/lib/training/position-payload'
import GameReviewClient from '@/components/workbench/GameReviewClient'
import ReviewExercise from '@/components/workbench/ReviewExercise'
import ReplyExercise from '@/components/workbench/ReplyExercise'
import { theirReply } from '@/lib/review/their-reply'
import { drawnMove } from '@/lib/auth/wanted'
import { commitReviewMove, commitReviewReply } from './actions'

export const metadata: Metadata = { title: 'Game review' }
export const maxDuration = 15

interface Props {
  params: Promise<{ id: string }>
  searchParams: Promise<{ chain?: string; at?: string; card?: string; list?: string; drew?: string; show?: string }>
}

export default async function GameReviewPage(props: Props) {
  const searchParams = await props.searchParams;
  const params = await props.params;
  const supabase = await createClient()
  const { userId, verified, confirmed } = await earlyUser(supabase)
  const reviewRead = userId ? loadGameReview(supabase, params.id, userId, verified) : null
  reviewRead?.catch(() => undefined)
  if (!userId || !(await confirmed)) {
    const chain = new URLSearchParams()
    if (typeof searchParams.chain === 'string' && /^\d+$/.test(searchParams.chain)) chain.set('chain', searchParams.chain)
    const review = `/games/${encodeURIComponent(params.id)}/review${chain.size ? `?${chain}` : ''}`
    redirect(`/login?${new URLSearchParams({ next: review })}`)
  }

  const review = await reviewRead
  if (!review) notFound()
  const chain = searchParams.chain ? parseInt(searchParams.chain, 10) : null
  const initialChainRootPly = Number.isFinite(chain) ? chain : null
  const plyOf = (v: unknown) => typeof v === 'string' && /^\d{1,4}$/.test(v) ? Number(v) : null

  const recorder = reviewRecorderEnabled()
  if (!recorder && reviewTryFirstEnabled()) {
    const move = reviewExerciseMove(review)
    if (move) {
      const { data, error } = await ownedPositions(userId, POSITION_PUBLIC_SELECT)
        .eq('game_id', params.id).eq('root_ply', move.ply_number)
        .eq('fen', move.fen_before).eq('side_to_move', review.game.user_color)
        .eq('root_move_san', move.san).not('best_move', 'is', null).not('eval_cp', 'is', null)
        .returns<PublicPositionRow[]>().maybeSingle()
      if (error) throw new Error('Could not load the review position')
      let offerable = false
      if (data) {
        const best = await ownedPositions(userId, 'best_move')
          .eq('id', data.id).returns<{ best_move: string | null }[]>().maybeSingle()
        if (best.error) throw new Error('Could not load the review position')
        offerable = offerableReviewRow({ fen: data.fen, root_move_san: move.san, best_move: best.data?.best_move ?? null })
      }
      if (data && offerable) {
        return <ReviewExercise key={data.id + data.fen} position={toPublicPosition(data)}
          commitAction={commitReviewMove.bind(null, params.id, data.id, data.fen, initialChainRootPly)} />
      }
    }
  }
  const reply = reviewTheirReplyEnabled() && theirReply(review)
  if (reply && !recorder) return <ReplyExercise key={params.id + reply.prompt.fen} prompt={reply.prompt}
    commitAction={commitReviewReply.bind(null, params.id, reply.prompt.fen, initialChainRootPly, null)} />
  const relatedBoards = await loadRelatedBoards(supabase, review)
  return <GameReviewClient {...review} relatedBoards={relatedBoards} initialChainRootPly={initialChainRootPly} initialPly={plyOf(searchParams.at)} initialCard={plyOf(searchParams.card)} initialList={typeof searchParams.list === 'string' ? searchParams.list : null} drew={drawnMove(searchParams.drew)} showBetter={searchParams.show === 'better'}
    betterMoveUrl={recorder ? `/api/games/${params.id}/better-move` : null}
    replyExercise={recorder && reply
      ? { prompt: reply.prompt, commitAction: commitReviewReply.bind(null, params.id, reply.prompt.fen, initialChainRootPly, null) }
      : null} />
}
