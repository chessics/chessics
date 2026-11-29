export interface TrackPoint {
  ply: number
  value: number
}

export type TrackKind = 'position' | 'time' | 'material'

export interface Track {
  kind: TrackKind
  points: TrackPoint[]
}

export type MarkKind = 'blunder' | 'mistake' | 'missed_chance' | 'opponent_blunder'

export interface Mark {
  ply: number
  kind: MarkKind
  moveSan: string
}

export type StopRole = 'before_turn' | 'turn' | 'reply' | 'end'

export interface Stop {
  ply: number
  role: StopRole
  sentenceKey: string
}

export type MaterialByPly = (ply: number) => { white: number; black: number } | null

export type HeatBand = 'quick' | 'usual' | 'long' | 'very_long'
export type ClockHeat = (ply: number) => HeatBand | null
