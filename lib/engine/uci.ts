export interface Found {
  depth: number
  centipawns: number | null
  mate: number | null
  continuationArr: string[]
}

export function lastExact(lines: readonly string[], whiteToMove: boolean): Found | null {
  for (let i = lines.length - 1; i >= 0; i--) {
    const m = lines[i].match(/^info depth (\d+) .*\bscore (cp|mate) (-?\d+) (?!lowerbound|upperbound).*?\bpv (.+)$/)
    if (!m) continue
    const score = Number(m[3]) * (whiteToMove ? 1 : -1)
    return { depth: Number(m[1]), centipawns: m[2] === 'cp' ? score : null, mate: m[2] === 'mate' ? score : null, continuationArr: m[4].trim().split(/\s+/) }
  }
  return null
}
