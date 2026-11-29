'use client'

import { useMemo, useState } from 'react'
import Recorder, { type RecorderMove } from './Recorder'
import { materialByPly } from '@/lib/review/material'
import { clockHeat } from '@/lib/review/clock-heat'
import { RECORDER_SEEN_KEY } from '@/lib/review/recorder/scan'
import type { BracketChain, SeekKind } from '@/lib/review/recorder/marks'
import type { Color, Result } from '@/lib/supabase/types'

interface HarnessProps {
  gameId: string
  moves: (RecorderMove & { fen_after?: string })[]
  pgn: string | null
  userColor: Color | null
  result: Result | null
  chains: BracketChain[]
}

export default function RecorderHarness({ gameId, moves, pgn, userColor, result, chains }: HarnessProps) {
  const material = useMemo(() => materialByPly(moves.map(m => ({ ply_number: m.ply_number, san: m.san, fen_before: m.fen_before ?? null, fen_after: m.fen_after ?? null }))), [moves])
  const heat = useMemo(() => clockHeat({ pgn, moves, userColor }), [pgn, moves, userColor])
  const [seek, setSeek] = useState<{ ply: number; kind: SeekKind } | null>(null)
  const [stop, setStop] = useState<number | null | undefined>(undefined)
  return (
    <div className="grid gap-6 min-[900px]:grid-cols-[minmax(0,480px)_minmax(0,1fr)]">
      <div className="text-sm" style={{ color: 'var(--text-muted)', background: 'var(--surface)', aspectRatio: '1 / 1', maxWidth: 480, display: 'grid', placeItems: 'center' }}>
        <div className="text-center px-4">
          <p data-harness="seek">{seek ? `Board: position before ply ${seek.ply} (${seek.kind})` : 'Board: nothing pressed yet'}</p>
          <p data-harness="stop">{stop === undefined ? 'Scan: not ended yet' : stop === null ? 'Scan ended: no turning point' : `Scan ended at ply ${stop}`}</p>
          <button type="button" className="underline mt-3" onClick={() => { try { localStorage.removeItem(RECORDER_SEEN_KEY) } catch {} location.reload() }}>
            Forget seen games and reload
          </button>
        </div>
      </div>
      <div className="min-w-0">
        <Recorder gameId={gameId} moves={moves} pgn={pgn} userColor={userColor} result={result} chains={chains}
          material={material} heat={heat} currentPly={seek ? seek.ply - 1 : null}
          onSeek={(ply, kind) => setSeek({ ply, kind })} onScanEnd={setStop} />
      </div>
    </div>
  )
}
