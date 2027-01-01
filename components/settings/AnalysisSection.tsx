'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import OptionPicker from '@/components/ui/OptionPicker'
import { playChime } from '@/lib/board/sound'
import { settingsError } from '@/lib/settings/messages'
import { askToNotify, notifyAccess, sendTestNotification, type NotifyAccess } from '@/lib/settings/notify'
import { DEFAULT_LEVEL } from '@/lib/settings/prefs'
import { setPref, usePrefs } from '@/lib/settings/store'
import { Button, Group, Row, Say, SegmentsRow, SwitchRow, type Said } from './controls'
import { saveLevel, type AccountState } from './use-account'

const BATCHES = (['10', '25', '50', '100'] as const).map((n) => ({ value: n, label: n }))
const GAMES = [
  { value: 'rapid_blitz', label: 'Rapid and blitz' },
  { value: 'all', label: 'All' },
] as const
const SOUNDS = [
  { value: 'off', label: 'Off' },
  { value: 'quiet', label: 'Quiet' },
  { value: 'full', label: 'Full' },
] as const
const LEVELS = ['Complete beginners', 'Casual players', 'Club players', 'Serious improvers', 'Advanced players'].map((label, i) => ({ value: String(i), label }))

const SAMPLES = [
  'You left your king open and your opponent attacked it.',
  'You moved the pawns in front of your king, and your opponent attacked through the gap.',
  'Pushing the pawns in front of your king weakened its cover, and your opponent’s pieces got in.',
  'Those pawn moves gave up the dark squares around your king, and with them the initiative.',
  'The pawn moves cost a tempo and traded lasting king safety for activity that never came.',
]

export default function AnalysisSection({ state }: { state: AccountState }) {
  const { prefs } = usePrefs()
  const signedIn = state.load.kind !== 'signed-out'
  return (
    <>
      {!signedIn && <p className="set-notice"><Link href="/login" className="set-link">Sign in</Link> to choose how your own games are found and analyzed.</p>}
      {signedIn && (
        <Group title="Your games">
          <SwitchRow
            id="import"
            label="Find new games"
            hint={prefs.import === 'on' ? 'Looks for new games when you open Chessics, and for 30 days after.' : 'Off. “Check for new games” in your library still works.'}
            checked={prefs.import === 'on'}
            onChange={(on) => setPref('import', on ? 'on' : 'off')}
          />
          <SegmentsRow id="batch" label="Games in an analysis" hint="Where the choice starts. You can change it each time." value={prefs.batch} options={BATCHES} onChange={(v) => setPref('batch', v)} />
          <SegmentsRow id="games" label="Which games" hint="For older games, fetched when an analysis needs more than your library has." value={prefs.games} options={GAMES} onChange={(v) => setPref('games', v)} />
          <LevelRow state={state} />
        </Group>
      )}
      <Group title="When it’s done">
        <NotifyRow />
        <SegmentsRow
          id="chime"
          label="Play a sound"
          hint="Two notes."
          value={prefs.chime}
          options={SOUNDS}
          onChange={(v) => {
            setPref('chime', v)
            if (v !== 'off') playChime(v)
          }}
        />
      </Group>
    </>
  )
}

function LevelRow({ state }: { state: AccountState }) {
  const [said, setSaid] = useState<Said | null>(null)
  const account = state.load.kind === 'ready' ? state.load.account : null
  async function pick(value: string) {
    if (!account) return
    const before = account.level
    const level = Number(value)
    if (level === before) return
    setSaid(null)
    const res = await saveLevel(state, level, before)
    setSaid(res.ok ? { tone: 'ok', text: 'Saved. Your next report uses it.' } : { tone: 'error', text: settingsError(res.code) })
  }
  return (
    <Row id="level" label="Reports written for" hint="The words change, not the findings.">
      {state.load.kind === 'failed'
        ? <Button onClick={state.retry}>Didn’t load. Try again</Button>
        : <OptionPicker className="set-picker" label="Reports written for" value={String(account?.level ?? DEFAULT_LEVEL)} options={LEVELS} disabled={!account} onChange={(v) => void pick(v)} />}
      {state.load.kind !== 'failed' && <Sample level={account?.level ?? null} />}
      <Say said={said} />
    </Row>
  )
}

function Sample({ level }: { level: number | null }) {
  const shown = level === null ? null : SAMPLES[level] ? level : DEFAULT_LEVEL
  return (
    <div className="set-sample">
      <p className="set-hint">For example</p>
      {SAMPLES.map((words, i) => <p key={words} aria-hidden={i !== shown || undefined} data-shown={i === shown || undefined}>“{words}”</p>)}
    </div>
  )
}

function NotifyRow() {
  const { prefs } = usePrefs()
  const [access, setAccess] = useState<NotifyAccess | null>(null)
  const [said, setSaid] = useState<Said | null>(null)
  useEffect(() => {
    const read = () => setAccess(notifyAccess())
    read()
    window.addEventListener('focus', read)
    return () => window.removeEventListener('focus', read)
  }, [])

  async function toggle(on: boolean) {
    setSaid(null)
    if (!on) return setPref('notify', 'off')
    const answer = await askToNotify()
    setAccess(answer)
    if (answer === 'granted') setPref('notify', 'on')
    else if (answer === 'default') setSaid({ tone: 'error', text: 'Your browser needs a yes before it can show one.' })
  }

  const on = prefs.notify === 'on' && access === 'granted'
  const hint =
    access === 'unsupported' ? 'This browser can’t show notifications.'
      : access === 'denied' ? 'Your browser is blocking them. Allow notifications for this site in its settings, then come back.'
        : 'From your browser, while a Chessics tab is open in the background.'
  return (
    <SwitchRow id="notify" label="Notify me" hint={hint} checked={on} disabled={access === 'unsupported' || access === 'denied'} onChange={(v) => void toggle(v)}>
      {on && (
        <Button
          tone="quiet"
          onClick={() => setSaid(sendTestNotification()
            ? { tone: 'ok', text: 'Sent. If nothing showed up, check your computer’s notification settings.' }
            : { tone: 'error', text: 'This browser didn’t let it through.' })}
        >
          Send a test
        </Button>
      )}
      <Say said={said} />
    </SwitchRow>
  )
}
