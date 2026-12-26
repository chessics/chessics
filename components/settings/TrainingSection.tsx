'use client'

import type { CSSProperties } from 'react'
import { useState } from 'react'
import { LADDER_STORAGE_KEY } from '@/lib/puzzles/adaptive'
import { setPref, usePrefs } from '@/lib/settings/store'
import { INTRO_KEY } from '@/lib/training/early-next'
import { SPACING_MS } from '@/lib/training/session'
import { Button, Group, Row, Say, SegmentsRow, SwitchRow, type Said } from './controls'
import TrainingPreview from './TrainingPreview'

const REPLAYS = [
  { value: 'slow', label: 'Slow' },
  { value: 'normal', label: 'Normal' },
  { value: 'fast', label: 'Fast' },
] as const

const DAY_MS = 86_400_000
const days = (ms: number) => Math.round(ms / DAY_MS)
const spell = (n: number) => (n % 7 === 0 ? (n === 7 ? '1 week' : `${n / 7} weeks`) : `${n} days`)

export function Schedule() {
  const waits = [SPACING_MS.afterMiss, ...SPACING_MS.afterCorrect].map(days)
  return (
    <ol className="set-schedule">
      {waits.map((n, i) => (
        <li key={i} style={{ '--days': n } as CSSProperties}>
          <b>{i === 0 ? 'Miss' : 'Right'}</b>
          <span>{spell(n)}</span>
        </li>
      ))}
      <li data-last>
        <b>Right</b>
        <span>Learned</span>
      </li>
    </ol>
  )
}

function ForgetRow({ id, label, hint, action, storageKey, done }: { id: string; label: string; hint: string; action: string; storageKey: string; done: string }) {
  const [said, setSaid] = useState<Said | null>(null)
  return (
    <Row id={id} label={label} hint={hint}>
      <Button
        onClick={() => {
          try {
            window.localStorage.removeItem(storageKey)
            setSaid({ tone: 'ok', text: done })
          } catch {
            setSaid({ tone: 'error', text: 'This browser is blocking storage, so nothing was kept to reset.' })
          }
        }}
      >
        {action}
      </Button>
      <Say said={said} />
    </Row>
  )
}

export default function TrainingSection() {
  const { prefs } = usePrefs()
  return (
    <>
      <div className="set-with-demo">
        <Group>
          <SwitchRow id="intro" label="Opponent’s last move" hint="Plays the move before yours when a position opens." checked={prefs.intro === 'on'} onChange={(on) => setPref('intro', on ? 'on' : 'off')} />
          <SegmentsRow id="replay" label="Replay speed" hint="How fast your game plays on after a miss." value={prefs.replay} options={REPLAYS} onChange={(v) => setPref('replay', v)} />
        </Group>
        <TrainingPreview />
        <Group title="Start over">
          <ForgetRow id="again" label="Training introduction" hint="What you read before your first session." action="Show it again" storageKey={INTRO_KEY} done="You’ll see it next time you train." />
          <ForgetRow id="ladder" label="Waiting puzzles" hint="The puzzles you get while an analysis runs. They adjust to you." action="Reset difficulty" storageKey={LADDER_STORAGE_KEY} done="The next one starts from the beginning again." />
        </Group>
      </div>
      <Group title="Positions">
        <Row id="schedule" label="When positions come back" hint="A miss at any point starts it again. After three right in a row it’s learned and doesn’t come back." wide>
          <Schedule />
        </Row>
      </Group>
    </>
  )
}
