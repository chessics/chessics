'use client'

import { useEffect, useState, type CSSProperties } from 'react'
import { playBoardSound } from '@/lib/board/sound'
import { prefersReducedMotion } from '@/lib/motion'
import { BOARDS, boardColours, PIECE_SETS, pieceUrl } from '@/lib/settings/boards'
import type { Prefs } from '@/lib/settings/prefs'
import { setPref, usePrefs } from '@/lib/settings/store'
import { PIECE_IMAGES, type PieceCode } from '@/lib/share/pieces'
import BoardPreview from './BoardPreview'
import { Group, SegmentsRow, SwitchRow, TilesRow } from './controls'

const SPEEDS = [
  { value: 'off', label: 'Instant' },
  { value: 'fast', label: 'Fast' },
  { value: 'normal', label: 'Normal' },
  { value: 'slow', label: 'Slow' },
] as const
const SOUNDS = [
  { value: 'off', label: 'Off' },
  { value: 'quiet', label: 'Quiet' },
  { value: 'full', label: 'Full' },
] as const

const named = <V extends string>(list: ReadonlyArray<{ id: V; name: string }>) => list.map((x) => ({ value: x.id, label: x.name }))
const picture = (set: Prefs['pieces'], code: PieceCode) => (set === 'classic' ? PIECE_IMAGES[code] : pieceUrl(set, code))

function Squares({ board, pieces, codes }: { board: Prefs['board']; pieces: Prefs['pieces']; codes: readonly [PieceCode, PieceCode] }) {
  const { light, dark } = boardColours(board)
  return (
    <span className="set-squares" style={{ '--light': light, '--dark': dark } as CSSProperties}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {codes.map((c) => <img key={c} src={picture(pieces, c)} alt="" width={45} height={45} draggable={false} />)}
    </span>
  )
}

export default function BoardSection() {
  const { prefs } = usePrefs()
  const [still, setStill] = useState(false)
  useEffect(() => setStill(prefersReducedMotion()), [prefs.motion])
  return (
    <div className="set-with-board">
      <BoardPreview />
      <div className="set-with-board-all">
        <div className="set-with-board-rows">
          <Group>
            <TilesRow id="board" label="Squares" kind="board" value={prefs.board} options={named(BOARDS)} onChange={(v) => setPref('board', v)} picture={(v) => <Squares board={v} pieces={prefs.pieces} codes={['bn', 'wq']} />} />
            <TilesRow id="pieces" label="Pieces" kind="pieces" value={prefs.pieces} options={named(PIECE_SETS)} onChange={(v) => setPref('pieces', v)} picture={(v) => <Squares board={prefs.board} pieces={v} codes={['bk', 'wn']} />} />
          </Group>
          <Group title="On the board">
            <SwitchRow id="coords" label="Coordinates" hint="Letters and numbers along the edge." checked={prefs.coords === 'on'} onChange={(on) => setPref('coords', on ? 'on' : 'off')} />
            <SwitchRow id="lastmove" label="Last move" hint="Tints the two squares it used." checked={prefs.lastmove === 'on'} onChange={(on) => setPref('lastmove', on ? 'on' : 'off')} />
            <SwitchRow id="dests" label="Legal moves" hint="Dots where a picked-up piece can go." checked={prefs.dests === 'on'} onChange={(on) => setPref('dests', on ? 'on' : 'off')} />
            <SwitchRow id="evalbar" label="Evaluation bar" hint="Beside the board in a game review." checked={prefs.evalbar === 'on'} onChange={(on) => setPref('evalbar', on ? 'on' : 'off')} />
          </Group>
        </div>
        <div className="set-with-board-more">
          <Group title="Movement and sound">
            <SegmentsRow id="speed" label="Piece speed" hint={still ? 'Pieces don’t slide while less motion is on.' : undefined} disabled={still} value={prefs.speed} options={SPEEDS} onChange={(v) => setPref('speed', v)} />
            <SegmentsRow
              id="sound"
              label="Move sounds"
              value={prefs.sound}
              options={SOUNDS}
              onChange={(v) => {
                setPref('sound', v)
                playBoardSound('move', v)
              }}
            />
          </Group>
        </div>
      </div>
    </div>
  )
}
