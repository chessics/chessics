'use client'

import { Fragment, useEffect, useState } from 'react'

type Line = [keys: readonly (readonly string[])[], does: string]

export const SHORTCUTS: ReadonlyArray<{ id: string; title: string; note?: string; lines: readonly Line[] }> = [
  {
    id: 'keys-train',
    title: 'Training keys',
    lines: [
      [[['←'], ['↑'], ['↓'], ['→']], 'Move around the board'],
      [[['Enter']], 'Pick up a piece, then draw its move'],
      [[['Enter']], 'On the same square again: play it'],
      [[['mod', 'Enter']], 'Play the drawn move from anywhere'],
      [[['Enter']], 'After the answer: go on'],
    ],
  },
  {
    id: 'keys-replay',
    title: 'Replay keys',
    note: 'While a line plays after a miss.',
    lines: [
      [[['←'], ['→']], 'One move back or on'],
      [[['Space']], 'Pause or play'],
      [[['Enter']], 'Skip to the end'],
    ],
  },
  {
    id: 'keys-review',
    title: 'Game review keys',
    lines: [
      [[['←'], ['→']], 'Previous or next move'],
      [[['↑']], 'Start of the game'],
      [[['↓']], 'End of the game'],
    ],
  },
  {
    id: 'keys-reports',
    title: 'Report keys',
    note: 'On the line of games at its top.',
    lines: [
      [[['←'], ['→']], 'Previous or next game'],
      [[['Home'], ['End']], 'First or last game'],
      [[['Space']], 'Play the moment again'],
      [[['Enter']], 'Open its review'],
    ],
  },
  {
    id: 'keys-games',
    title: 'Game library keys',
    lines: [
      [[['↑'], ['↓']], 'Previous or next game'],
      [[['→']], 'Over to its board'],
      [[['←']], 'Back to the list'],
      [[['Esc']], 'Clear the search'],
    ],
  },
]

const SPOKEN: Record<string, string> = { '←': 'Left arrow', '→': 'Right arrow', '↑': 'Up arrow', '↓': 'Down arrow', '⌘': 'Command' }

export default function ShortcutsSection() {
  const [mod, setMod] = useState('Ctrl')
  useEffect(() => {
    if (/mac|iphone|ipad/i.test(navigator.platform)) setMod('⌘')
  }, [])
  return (
    <div className="set-keys">
      {SHORTCUTS.map((group) => (
        <section key={group.id} data-setting={group.id} aria-label={group.title}>
          <h4>{group.title}</h4>
          {group.note && <p className="set-hint">{group.note}</p>}
          <dl>
            {group.lines.map(([keys, does]) => (
              <div key={does}>
                <dt>
                  {keys.map((together, i) => (
                    <Fragment key={i}>
                      {i > 0 && <span className="sr-only"> or </span>}
                      <span className="set-chord">
                        {together.map((k) => {
                          const cap = k === 'mod' ? mod : k
                          return <kbd key={k} aria-label={SPOKEN[cap]}>{cap}</kbd>
                        })}
                      </span>
                    </Fragment>
                  ))}
                </dt>
                <dd>{does}</dd>
              </div>
            ))}
          </dl>
        </section>
      ))}
    </div>
  )
}
