import { ChevronRight } from 'lucide-react'
import type { GradeGroup, Verdict } from '@/lib/review/moments'
import type { MoveClassification } from '@/lib/supabase/types'
import Badge, { type BadgeKind } from './Badge'

export const GRADE_WORDS: Record<MoveClassification, [one: string, many: string]> = {
  brilliant: ['Brilliant', 'Brilliant'], excellent: ['Excellent', 'Excellent'], good: ['Good', 'Good'],
  inaccuracy: ['Inaccuracy', 'Inaccuracies'], mistake: ['Mistake', 'Mistakes'], blunder: ['Blunder', 'Blunders'],
}

export default function Summary({ said, groups, accuracy, slide = null, onOpen, onPoint, onChoose, onAccuracy }: {
  said: Verdict | null
  groups: GradeGroup[]
  accuracy: number | null
  slide?: { label: string; kind: BadgeKind; ply: number } | null
  onOpen: (ply: number) => void
  onPoint: (group: GradeGroup | null) => void
  onChoose: (group: GradeGroup) => void
  onAccuracy: () => void
}) {
  const [lead, tail] = said ? said.name ? said.text.split(said.name) : [said.text] : []
  const most = Math.max(1, ...groups.map(g => g.plies.length))
  return (
    <div className="study-summary">
      {said && <h2 className="study-said">{lead}{said.ply !== null && <button type="button" onClick={() => onOpen(said.ply!)}>{said.name}</button>}{tail}</h2>}
      {groups.length > 0 && (
        <div className="study-grades" role="group" aria-label="Your moves by quality" onPointerLeave={() => onPoint(null)}>
          {groups.map((group, i) => {
            const n = group.plies.length
            const word = GRADE_WORDS[group.grade][n === 1 ? 0 : 1]
            return (
              <button key={group.grade} type="button" data-kind={group.grade} disabled={n === 0}
                aria-label={`${word}: ${n} ${n === 1 ? 'move' : 'moves'}`}
                onPointerEnter={e => { if (e.pointerType === 'mouse') onPoint(n ? group : null) }}
                onFocus={() => onPoint(group)} onBlur={() => onPoint(null)} onClick={() => onChoose(group)}>
                <Badge kind={group.grade} />
                <span>{word}</span>
                <span className="grade-track" aria-hidden><i style={{ transform: `scaleX(${n / most})`, '--i': i } as React.CSSProperties} /></span>
                <strong>{n}</strong>
              </button>
            )
          })}
        </div>
      )}
      {slide && (
        <button type="button" className="study-slide" onClick={() => onOpen(slide.ply)}>
          <Badge kind={slide.kind} thread /><span>Started a slide</span><strong>{slide.label}</strong><ChevronRight size={16} aria-hidden />
        </button>
      )}
      {accuracy !== null && (
        <button type="button" className="study-accuracy" onClick={onAccuracy}>
          <span>Accuracy</span><strong>{accuracy.toFixed(0)}%</strong><ChevronRight size={16} aria-hidden />
        </button>
      )}
    </div>
  )
}
