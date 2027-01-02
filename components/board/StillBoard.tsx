import 'chessground/assets/chessground.base.css'
import 'chessground/assets/chessground.cburnett.css'

const ROLE: Record<string, string> = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' }

export function stillBoard(fen: string, orientation: 'white' | 'black', lastMove: [string, string] | null): string {
  const white = orientation === 'white'
  const at = (file: number, row: number) => `style="left:${(white ? file : 7 - file) * 12.5}%;top:${(white ? row : 7 - row) * 12.5}%"`
  const squares = (lastMove ?? []).map(s => `<square class="last-move" ${at(s.charCodeAt(0) - 97, 8 - Number(s[1]))}></square>`)
  const pieces: string[] = []
  fen.split(' ')[0].split('/').forEach((rank, row) => {
    let file = 0
    for (const ch of rank) {
      if (/\d/.test(ch)) { file += Number(ch); continue }
      const role = ROLE[ch.toLowerCase()]
      if (role) pieces.push(`<piece class="${ch === ch.toLowerCase() ? 'black' : 'white'} ${role}" ${at(file, row)}></piece>`)
      file++
    }
  })
  const coords = (kind: string, names: string) => `<coords class="${kind}${white ? '' : ' black'}">${Array.from(names, n => `<coord>${n}</coord>`).join('')}</coords>`
  return `<cg-container><cg-board>${squares.join('')}${pieces.join('')}</cg-board>${coords('ranks', '12345678')}${coords('files', 'abcdefgh')}</cg-container>`
}

export default function StillBoard({ fen, orientation, lastMove }: { fen: string; orientation: 'white' | 'black'; lastMove: [string, string] | null }) {
  return <div className={`cg-wrap still-board orientation-${orientation}`} aria-hidden style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', pointerEvents: 'none' }}
    dangerouslySetInnerHTML={{ __html: stillBoard(fen, orientation, lastMove) }} />
}
