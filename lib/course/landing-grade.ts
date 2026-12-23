import { Chess } from 'chess.js'

export interface CaptureOption {
  from: string
  to: string
  san: string
  wins: boolean
  haul: string | null
}

export function haulAnswer(haul: string): string {
  if (haul === 'is mate') return 'It is mate.'
  const ahead = haul.match(/^takes (the \w+) and comes out ahead$/)
  const said = ahead ? `${ahead[1]}, and they come out ahead` : haul.replace(/^wins /, '').replace(/ and promotes$/, ', and they promote')
  return `${said.charAt(0).toUpperCase()}${said.slice(1)}.`
}

export interface CaptureTask {
  fen: string
  square: string
  piece: string
  captures: CaptureOption[]
}

export type CaptureGrade = 'found' | 'weak' | 'elsewhere' | 'not-a-capture' | 'illegal'

export function gradeCapture(task: CaptureTask, uci: string): { grade: CaptureGrade; san: string | null } {
  const from = uci.slice(0, 2)
  const to = uci.slice(2, 4)
  const option = task.captures.find(c => c.from === from && c.to === to)
  if (option) return { grade: option.wins ? 'found' : 'weak', san: option.san }
  let san: string | null = null
  let captured = false
  try {
    const m = new Chess(task.fen).move({ from, to, promotion: uci[4] ?? 'q' })
    san = m.san
    captured = Boolean(m.captured)
  } catch {
    return { grade: 'illegal', san: null }
  }
  return { grade: captured ? 'elsewhere' : 'not-a-capture', san }
}

export function captureSentence(task: CaptureTask, result: { grade: CaptureGrade; san: string | null }, misses: number): string {
  const winner = task.captures.find(c => c.wins)
  switch (result.grade) {
    case 'found':
      return `${result.san} ${task.captures.find(c => c.san === result.san)?.haul ?? `takes the ${task.piece}`}.`
    case 'weak':
      return winner ? `${result.san} takes the ${task.piece}, but ${winner.san} wins more.` : `${result.san} takes the ${task.piece}.`
    case 'elsewhere':
      return `${result.san} takes something else; the ${task.piece} is on ${task.square}.${misses >= 2 && winner ? ` Try ${winner.san}.` : ''}`
    case 'not-a-capture':
      return `${result.san} takes nothing; the ${task.piece} is on ${task.square}.${misses >= 2 && winner ? ` Try ${winner.san}.` : ''}`
    default:
      return 'That move is not legal here.'
  }
}
