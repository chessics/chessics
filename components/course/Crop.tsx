import type { CSSProperties } from 'react'
import 'chessground/assets/chessground.base.css'
import 'chessground/assets/chessground.cburnett.css'
import { arrowPath } from '@/components/landing/scroll/StaticBoard'
import { cell, cropOf, lostOn, piecesOf, played, within, type Placed } from '@/lib/course/crop'
import type { PathBoard } from '@/lib/course/path-boards'

const piece = (p: Placed, [x, y]: [number, number], name = '', style = '') => `<piece class="${p.color} ${p.role}${name}" style="transform:translate(${x * 100}%,${y * 100}%)${style}"></piece>`

export function Whole({ fen, color }: { fen: string; color: 'white' | 'black' }) {
  return (
    <span className="cp-crop" aria-hidden="true">
      <span className="cp-crop-board cg-wrap" style={{ inset: 0 }}>
        <span className="cp-crop-pieces" dangerouslySetInnerHTML={{ __html: piecesOf(fen).map(p => piece(p, cell(p.square, color))).join('') }} />
      </span>
    </span>
  )
}

export default function Crop({ board: b }: { board: PathBoard }) {
  const { x, y, n } = cropOf(b)
  const at = (square: string) => cell(square, b.color)
  const over = b.threat && !within({ x, y, n }, b.threat.from, b.color) ? b.threat : null
  const t = over ? null : b.threat
  const pieces = piecesOf(over ? played(b.after, over) : b.after)
    .filter(p => within({ x, y, n }, p.square, b.color))
    .map(p => {
      const [cx, cy] = at(p.square)
      const takes = t?.from === p.square
      const [tx, ty] = takes ? at(t!.to) : [cx, cy]
      return piece(p, [cx, cy], takes ? ' is-taker' : t?.to === p.square ? ' is-taken' : '', takes ? `;--dx:${(tx - cx) * 100}%;--dy:${(ty - cy) * 100}%` : '')
    })
    .join('')
  const [lx, ly] = at(lostOn(b))
  const [cx, cy] = over ? at(over.to) : [0, 0]
  const arrow = t && arrowPath(t.from, t.to, b.color === 'black')
  return (
    <span className="cp-crop" aria-hidden="true">
      <span className="cp-crop-board cg-wrap" style={{ width: `${800 / n}%`, height: `${800 / n}%`, left: `${(-x / n) * 100}%`, top: `${(-y / n) * 100}%`, ['--n' as string]: n } as CSSProperties}>
        <span className="cp-crop-lit" style={{ left: `${lx * 12.5}%`, top: `${ly * 12.5}%` }} />
        {over && <span className="cp-crop-lit is-theirs" style={{ left: `${cx * 12.5}%`, top: `${cy * 12.5}%` }} />}
        <span className="cp-crop-pieces" dangerouslySetInnerHTML={{ __html: pieces }} />
        {arrow && (
          <svg viewBox="0 0 8 8">
            <path d={arrow.shaft} pathLength={1} />
            <polygon points={arrow.head} />
          </svg>
        )}
      </span>
    </span>
  )
}
