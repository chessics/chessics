'use client'

import { useRef, useState, type FormEvent } from 'react'
import { countNoun } from '@/lib/count-noun'
import type { AccountSummary } from '@/lib/settings/account'
import { settingsError } from '@/lib/settings/messages'
import { PREF_KEYS } from '@/lib/settings/prefs'
import { setPref, usePrefs } from '@/lib/settings/store'
import { Button, Group, Row, Say, SwitchRow, type Said } from './controls'
import PasswordField from './PasswordField'
import { post, type AccountState } from './use-account'
import { useReset } from './use-reset'

export default function DataSection({ state }: { state: AccountState }) {
  const { prefs } = usePrefs()
  const signedIn = state.load.kind !== 'signed-out'
  const account = state.load.kind === 'ready' ? state.load.account : null
  return (
    <>
      {signedIn && (
        <Group title="Download">
          <DownloadRow id="export-games" what="games" label="Your games" hint="One PGN file. It opens in any chess program." empty={account?.counts.games === 0} />
          <DownloadRow id="export-all" what="all" label="Everything you did here" hint="Games, reports, training and course answers, play-outs, shared links and settings, as JSON." />
        </Group>
      )}
      <Group title="Privacy">
        <SwitchRow id="visits" label="Count my visits" hint="Which pages get opened, without cookies or your name." checked={prefs.visits === 'on'} onChange={(on) => setPref('visits', on ? 'on' : 'off')} />
        <Row id="keeps" label="What Chessics keeps" wide hint={<>
          {!signedIn && 'With an account: '}{signedIn ? 'Your' : 'your'} email, linked chess names, games and what the engine found in them, reports, training and course answers, play-outs, shared links and these settings.
          It also counts a few steps under your account, such as starting an analysis or sharing a position, whatever the switch above says.
          Games come from the public pages of Chess.com and Lichess, never with your password there.
        </>} />
      </Group>
      <Group title="Start over">
        <ResetRow state={state} />
      </Group>
      {signedIn && (
        <Group title="Leaving">
          <DeleteRow account={account} waiting={state.load.kind === 'loading'} />
        </Group>
      )}
    </>
  )
}

function DownloadRow({ id, what, label, hint, empty = false }: { id: string; what: 'games' | 'all'; label: string; hint: string; empty?: boolean }) {
  const [busy, setBusy] = useState(false)
  const [said, setSaid] = useState<Said | null>(null)
  async function press() {
    setBusy(true)
    setSaid(null)
    try {
      const res = await fetch(`/api/settings/export?what=${what}`)
      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as { error?: string }
        setSaid({ tone: 'error', text: settingsError(body.error) })
        return
      }
      const name = /filename="([^"]+)"/.exec(res.headers.get('Content-Disposition') ?? '')?.[1] ?? `chessics-${what}`
      const url = URL.createObjectURL(await res.blob())
      const link = document.createElement('a')
      link.href = url
      link.download = name
      link.click()
      setTimeout(() => URL.revokeObjectURL(url), 30_000)
      setSaid({ tone: 'ok', text: `Saved as ${name}.` })
    } catch {
      setSaid({ tone: 'error', text: settingsError(undefined) })
    } finally {
      setBusy(false)
    }
  }
  return (
    <Row id={id} label={label} hint={empty ? 'You have no games here yet.' : hint}>
      <Button busy={busy} disabled={empty} onClick={press}>{busy ? 'Preparing…' : 'Download'}<span className="sr-only"> {label.toLowerCase()}</span></Button>
      <Say said={said} />
    </Row>
  )
}

function ResetRow({ state }: { state: AccountState }) {
  const { changed, canUndo, press, error } = useReset(state, PREF_KEYS, { theme: true, level: true })
  return (
    <Row id="reset" label="Reset all settings" hint={canUndo ? 'Everything is back to how it came.' : changed ? 'Theme, board, sounds and the rest, back to how they came. Your games stay.' : 'Everything is as it came.'}>
      <Button disabled={!changed && !canUndo} onClick={press}>{canUndo ? 'Undo' : 'Reset all'}</Button>
      <Say said={error ? { tone: 'error', text: error } : null} />
    </Row>
  )
}

function DeleteRow({ account, waiting }: { account: AccountSummary | null; waiting: boolean }) {
  const opener = useRef<HTMLButtonElement>(null)
  const [wrong, setWrong] = useState(false)
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [password, setPassword] = useState('')
  const [said, setSaid] = useState<Said | null>(null)

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (busy) return
    setBusy(true)
    setSaid(null)
    setWrong(false)
    const res = await post('/api/settings/delete', { password })
    if (res.ok) return window.location.assign('/')
    setBusy(false)
    setWrong(res.code === 'wrong_password')
    setSaid({ tone: 'error', text: settingsError(res.code) })
  }

  const c = account?.counts
  const goes = [
    c?.games != null ? countNoun(c.games, 'game') : 'Every game',
    c?.reports != null ? countNoun(c.reports, 'report') : 'Every report',
    c?.answers != null ? countNoun(c.answers, 'training answer') : 'Every training answer',
    'Your course, play-outs, shared links, linked chess names and settings',
    account?.email ? `The login ${account.email}` : 'Your login',
  ]
  return (
    <Row id="delete" label="Delete account" hint="Your account and everything in it, for good." wide={open}>
      {!open && <Button ref={opener} disabled={waiting} onClick={() => setOpen(true)}>Delete account</Button>}
      {open && (
        <form className="set-form set-danger" onSubmit={submit}>
          <p className="set-label">This goes, and can’t be brought back:</p>
          <ul>{goes.map((g) => <li key={g}>{g}</li>)}</ul>
          <p className="set-hint">Your games stay on Chess.com and Lichess. To keep a copy of the rest, download it above first.</p>
          <input type="email" autoComplete="username" value={account?.email ?? ''} readOnly hidden />
          <PasswordField label="Your password" forgot refusal={wrong ? said : null} autoComplete="current-password" autoFocus value={password} onChange={setPassword} />
          <div className="set-buttons">
            <Button type="submit" tone="danger" busy={busy} disabled={!password}>{busy ? 'Deleting…' : 'Delete everything'}</Button>
            <Button tone="quiet" disabled={busy} onClick={() => { setOpen(false); setPassword(''); setSaid(null); setWrong(false); requestAnimationFrame(() => opener.current?.focus()) }}>Keep my account</Button>
          </div>
          <Say said={wrong ? null : said} />
        </form>
      )}
    </Row>
  )
}
