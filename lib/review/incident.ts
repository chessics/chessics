import type { Color } from '@/lib/supabase/types'
import type { HeatBand } from './recorder/types'
import { keyMomentSentences, type KeyMoment } from './key-moment'
import { moveNote, type NoteMove, type NoteTone } from './move-note'
import { judgeMove } from './judgement'
import { moveNumberOfPly } from './decided-at'

export interface IncidentSlide {
  root: { ply: number; san: string; moveNumber: number }
  blunder: { ply: number; san: string; moveNumber: number }
  sentence: string
}

export interface Incident {
  ply: number
  moveNumber: number
  san: string
  kind: KeyMoment['kind']
  title: string
  sentences: string[]
  tone: NoteTone | null
  brush: 'brass' | 'chain_root' | 'chain_blunder'
  slide: IncidentSlide | null
}

export function heatSentence(band: HeatBand | null): string | null {
  switch (band) {
    case 'quick': return 'You played it quicker than usual.'
    case 'usual': return 'You took about your usual time on it.'
    case 'long': return 'You took longer than usual on it.'
    case 'very_long': return 'You took much longer than usual on it.'
    default: return null
  }
}

export function incidentTitle(k: KeyMoment, tone: NoteTone | null = null): string {
  const costly = tone === 'blunder' ? 'A blunder' : tone === 'mistake' ? 'A mistake' : 'A costly move'
  const lead = k.kind === 'won' ? 'Where you took the lead' : k.kind === 'decided' ? 'Game decided at' : costly
  return `${lead}: move ${k.moveNumber}`
}

export function momentBrush(kind: KeyMoment['kind']): Incident['brush'] {
  return kind === 'won' ? 'brass' : kind === 'decided' ? 'chain_root' : 'chain_blunder'
}

export function decidingSlide(moment: KeyMoment, moves: readonly NoteMove[]): IncidentSlide | null {
  if (moment.kind !== 'decided' || !moment.terminal || moment.terminal.ply <= moment.ply) return null
  const row = moves.find(m => m.ply_number === moment.terminal!.ply)
  if (!row || row.san !== moment.terminal.san) return null
  const judged = judgeMove(row)
  const word = judged === 'blunder' || judged === 'mistake' ? `the ${judged} ` : ''
  const root = { ply: moment.ply, san: moment.san, moveNumber: moment.moveNumber }
  const blunder = { ply: moment.terminal.ply, san: moment.terminal.san, moveNumber: moveNumberOfPly(moment.terminal.ply) }
  return { root, blunder, sentence: `${root.san} at move ${root.moveNumber} led to ${word}${blunder.san} at move ${blunder.moveNumber}.` }
}

export interface IncidentInput {
  moment: KeyMoment | null
  why: string | null
  moves: readonly NoteMove[]
  userColor: Color | null
  heat?: ((ply: number) => HeatBand | null) | null
}

export function incidentReport({ moment, why, moves, userColor, heat }: IncidentInput): Incident | null {
  if (!moment) return null
  const [lead] = keyMomentSentences(moment)
  const sentences = [lead]
  if (moment.kind !== 'won') {
    const time = heatSentence(heat?.(moment.ply) ?? null)
    if (time) sentences.push(time)
    if (why) sentences.push(why)
  }
  const row = moves.find(m => m.ply_number === moment.ply)
  const note = row ? moveNote({ move: row, userColor }) : null
  return {
    ply: moment.ply,
    moveNumber: moment.moveNumber,
    san: moment.san,
    kind: moment.kind,
    title: incidentTitle(moment, note?.tone ?? null),
    sentences,
    tone: note?.tone ?? null,
    brush: momentBrush(moment.kind),
    slide: decidingSlide(moment, moves),
  }
}
