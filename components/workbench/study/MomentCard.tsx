import type { ReactNode } from 'react'
import { ArrowRight, Flag, RotateCcw, Undo2, X } from 'lucide-react'
import FeedbackButton from '@/components/feedback/FeedbackButton'
import type { FeedbackAbout } from '@/lib/feedback/message'
import MoveName from './MoveName'
import { moveLabel, type Reading } from '@/lib/review/moments'
import { LitProse, type LitSquares } from '@/components/board/lit-squares'
import Badge, { type BadgeKind } from './Badge'
import BetterButton, { type Better } from './BetterButton'

export default function MomentCard({ reading, badge, thread = false, slide = null, count, list, lit, better, following, line, then = null, onFollow, onClear, onExercise, about, near = null, guest = false }: {
  reading: Reading
  badge: BadgeKind | null
  thread?: boolean
  slide?: { role: 'root' | 'end'; via: number | null; other: string; otherSan: string; go: () => void } | null
  count: string | null
  list: string | null
  lit: LitSquares
  better: Better | null
  following: boolean | null
  line: string[]
  then?: { on: boolean; play: () => void } | null
  onFollow: () => void
  onClear: () => void
  onExercise: (() => void) | null
  about: () => FeedbackAbout
  near?: ReactNode
  guest?: boolean
}) {
  const name = moveLabel(reading.ply, reading.san)
  const sentence = better?.state === 'shown' && better.sentence ? better.sentence : reading.sentence
  const back = <><Undo2 size={16} aria-hidden />Back to {reading.san}</>
  const [grade, role] = reading.label.split(' · ')
  return (
    <section className="moment" aria-label={name}>
      <div className="moment-top">
        {reading.label && <p data-kind={badge ?? undefined}>{reading.own || reading.kind === 'lead' ? grade : `Their move. ${grade}`}{role && <span className="moment-role"> · {role}</span>}</p>}
        {list
          ? <button type="button" className="moment-list" onClick={onClear} aria-label={`${list}${count ? `, ${count}` : ''}. Back to the key moments`}>{count ?? list}<X size={14} aria-hidden /></button>
          : count && <span className="moment-count">{count}</span>}
      </div>
      <div key={reading.ply} className="moment-read" aria-live="polite">
        <h2>{badge && <Badge kind={badge} thread={thread} />}<span><MoveName name={name} /></span></h2>
        {(following || then?.on) && line.length > 0
          ? <p className="moment-line">{line.map((move, i) => <span key={i} data-on={i === line.length - 1 || undefined}>{move} </span>)}</p>
          : sentence && <p key={sentence} className="moment-sentence"><LitProse text={sentence} lit={lit} /></p>}
      </div>
      <div className="moment-near" aria-live="polite">{near}</div>
      <div className="moment-actions">
        {better && <BetterButton better={better} san={reading.san} ask="Show the better move" />}
        {then ? (
          <button type="button" key="then" onClick={then.play}>
            {then.on ? <><RotateCcw size={16} aria-hidden />Play it again</> : <><ArrowRight size={16} aria-hidden />See what would follow</>}
          </button>
        ) : slide ? (
          <button type="button" key="slide" aria-pressed={slide.role === 'root' ? !!following : undefined} onClick={slide.go}>
            {slide.role === 'root'
              ? following ? back : <><ArrowRight size={16} aria-hidden />See where it led</>
              : <><Undo2 size={16} aria-hidden />{slide.via !== null ? `Back to ${slide.otherSan}` : `Started at ${slide.other}`}</>}
          </button>
        ) : following !== null && (
          <button type="button" aria-pressed={following} onClick={onFollow}>
            {following ? back : <><ArrowRight size={16} aria-hidden />See what followed</>}
          </button>
        )}
        {onExercise && <button type="button" onClick={onExercise}>Guess their reply</button>}
        <FeedbackButton signedIn={!guest} tip="Report a problem" className="moment-report" about={() => {
          const { board, facts = [] } = about()
          return { board, facts: [...facts, `The page said: ${[reading.label && `${reading.label}.`, sentence].filter(Boolean).join(' ')}`] }
        }}>
          <Flag size={16} aria-hidden /><span>Report a problem</span>
        </FeedbackButton>
      </div>
    </section>
  )
}
