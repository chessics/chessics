import { ArrowUp, Check, Circle, Star } from 'lucide-react'
import type { MarkKind } from '@/lib/review/moments'

export type BadgeKind = MarkKind

const GLYPH: Record<BadgeKind, React.ReactNode> = {
  brilliant: '!!', chance: '!',
  excellent: <Star fill="currentColor" strokeWidth={0} />,
  good: <Check strokeWidth={3.5} />,
  lead: <ArrowUp strokeWidth={3.5} />,
  miss: <Circle strokeWidth={4} />,
  inaccuracy: '?!', mistake: '?', blunder: '??',
}

export default function Badge({ kind, className = '', style, thread = false }: { kind: BadgeKind; className?: string; style?: React.CSSProperties; thread?: boolean }) {
  if (!thread) return <span className={`badge ${className}`} data-kind={kind} style={style} aria-hidden>{GLYPH[kind]}</span>
  return (
    <span className={`badge-pair ${className}`} data-kind={kind} style={style} aria-hidden>
      <span className="badge" data-kind={kind}>{GLYPH[kind]}</span>
      <span className="badge-thread"><svg viewBox="0 0 12 10"><path d="M0 4h7v2H0z" /><path d="M6 0.5l6 4.5-6 4.5z" /></svg></span>
    </span>
  )
}
