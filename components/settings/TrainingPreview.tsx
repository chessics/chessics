'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import ChessBoard from '@/components/workbench/ChessBoard'
import { usePrefs } from '@/lib/settings/store'
import { replayWait } from '@/lib/training/replay-pace'
import { Button } from './controls'
import { replayStops } from './opera-game'

const OPEN_MS = 700
const THINK_MS = 1300

export default function TrainingPreview() {
  const { prefs } = usePrefs()
  const { before, asked, line } = useMemo(replayStops, [])
  const [at, setAt] = useState(0)
  const [playing, setPlaying] = useState(false)
  const shown = prefs.intro === 'on'

  useEffect(() => {
    if (!playing) return
    if (at >= line.length) return setPlaying(false)
    const wait = at === -1 ? OPEN_MS : at === 0 ? THINK_MS : replayWait(at - 1, prefs.replay)
    const timer = setTimeout(() => setAt((n) => n + 1), wait)
    return () => clearTimeout(timer)
  }, [playing, at, line.length, prefs.replay])

  const was = useRef({ intro: prefs.intro, replay: prefs.replay })
  useEffect(() => {
    const { intro, replay } = was.current
    if (intro === prefs.intro && replay === prefs.replay) return
    was.current = { intro: prefs.intro, replay: prefs.replay }
    setAt(replay !== prefs.replay ? 1 : shown ? -1 : 0)
    setPlaying(true)
  }, [prefs.intro, prefs.replay, shown])

  const now = at === -1 ? before : at === 0 ? asked : line[at - 1]
  const words = at === -1 ? 'A position opens' : at === 0 ? 'Your move' : at === 1 ? 'A miss' : 'The game plays on'
  return (
    <figure className="set-demo">
      <div className="set-demo-board" role="img" aria-label={`A training board. ${words}: ${at === -1 ? 'before your opponent’s move' : now.move}.`}>
        <ChessBoard fen={now.fen} orientation="black" lastMove={at === -1 || (at === 0 && !shown) ? null : now.last} size="100%" coordinates={false} viewOnly />
      </div>
      <figcaption>
        <span>
          <b>{words}</b>
          <span className="set-demo-move">
            {at === 0 && shown && 'After '}
            {(at > 0 || (at === 0 && shown)) && <span className="set-board-move">{now.move}</span>}
          </span>
        </span>
        <Button onClick={() => { if (!playing) setAt(shown ? -1 : 0); setPlaying(!playing) }}>{playing ? 'Stop' : 'Play'}</Button>
      </figcaption>
    </figure>
  )
}
