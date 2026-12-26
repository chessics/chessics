import type { Prefs } from './prefs'

export const BOARDS: ReadonlyArray<{ id: Prefs['board']; name: string; light: string; dark: string }> = [
  { id: 'walnut', name: 'Walnut', light: '#dfba85', dark: '#7a4f28' },
  { id: 'maple', name: 'Maple', light: '#f0dcb6', dark: '#bb9064' },
  { id: 'paper', name: 'Paper', light: '#f3e8c9', dark: '#bfa874' },
  { id: 'green', name: 'Green', light: '#ecebd2', dark: '#8aa96a' },
  { id: 'mist', name: 'Mist', light: '#dfe4e6', dark: '#93a8b3' },
  { id: 'ebony', name: 'Ebony', light: '#d3c8b4', dark: '#5c5248' },
]

export const PIECE_SETS: ReadonlyArray<{ id: Prefs['pieces']; name: string }> = [
  { id: 'classic', name: 'Classic' },
  { id: 'merida', name: 'Merida' },
  { id: 'chessnut', name: 'Chessnut' },
  { id: 'modern', name: 'Modern' },
  { id: 'fantasy', name: 'Fantasy' },
  { id: 'pixel', name: 'Pixel' },
]

export function pieceUrl(set: Exclude<Prefs['pieces'], 'classic'>, code: string): string {
  return `/pieces/${set}/${code[0]}${code[1].toUpperCase()}.svg`
}

export function boardColours(id: Prefs['board']): { light: string; dark: string } {
  return BOARDS.find((b) => b.id === id) ?? BOARDS[0]
}
