'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useId, useRef, useState, type FormEvent } from 'react'
import { countNoun } from '@/lib/count-noun'
import { MIN_PASSWORD, settingsError } from '@/lib/settings/messages'
import { Button, Group, Row, Say, type Said } from './controls'
import PasswordField from './PasswordField'
import { post, type AccountState } from './use-account'

export default function AccountSection({ state }: { state: AccountState }) {
  const { load } = state
  if (load.kind === 'signed-out') return <SignedOut />
  if (load.kind === 'failed') {
    return (
      <>
        <p className="set-notice" role="alert">
          Your account didn’t load. <button type="button" className="set-link" onClick={state.retry}>Try again</button>
        </p>
        <Devices />
      </>
    )
  }
  const account = load.kind === 'ready' ? load.account : null
  return (
    <>
      <div className="set-identity" aria-busy={account === null}>
        <div className="set-identity-who">
          <p className="set-identity-email">{account ? account.email : <span className="set-wait" style={{ width: '15em' }} />}</p>
          <p className="set-hint">{account ? `Member since ${since(account.since)}` : <span className="set-wait" style={{ width: '10em' }} />}</p>
        </div>
        <ul className="set-doors">
          <Door href="/games" n={account?.counts.games} one="game" also={account ? account.counts.analyzed : undefined} />
          <Door href="/reports" n={account?.counts.reports} one="report" also={null} />
          <Door href="/train" n={account?.counts.answers} one="training answer" also={null} />
        </ul>
      </div>
      <Group title="Sign-in">
        <EmailRow state={state} />
        <PasswordRow email={account?.email ?? ''} ready={account !== null} />
      </Group>
      <Devices />
    </>
  )
}

const Devices = () => (
  <Group title="Devices">
    <SignOutRow />
    <DevicesRow />
  </Group>
)

const since = (iso: string) => new Date(iso).toLocaleDateString('en-US', { day: 'numeric', month: 'long', year: 'numeric' })

function Door({ href, n, one, also }: { href: string; n: number | null | undefined; one: string;  also: number | null | undefined }) {
  if (n === null) return null
  const count = (c: number | undefined) => (c === undefined ? <span className="set-wait" style={{ width: '1.6em' }} /> : c.toLocaleString('en-US'))
  return (
    <li>
      <Link href={href}>
        <b>{count(n)}</b> <span>{n === undefined ? `${one}s` : countNoun(n, one).replace(/^\S+\s/, '')}</span>
        {also !== null && <small>, {count(also)} analyzed</small>}
      </Link>
    </li>
  )
}

function SignedOut() {
  return (
    <div className="set-identity">
      <div className="set-identity-who">
        <p className="set-identity-email">You’re not signed in</p>
        <p className="set-hint">Everything you change here is kept in this browser. Sign in and it follows you to your other devices.</p>
      </div>
      <div className="set-buttons">
        <Link href="/login" className="set-button" data-tone="main">Sign in</Link>
        <Link href="/signup" className="set-button">Create an account</Link>
      </div>
    </div>
  )
}

const FIELDS = /email|(wrong|short|same|weak)_password/

function useForm() {
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [said, setSaid] = useState<Said | null>(null)
  const [refused, setRefused] = useState<string | null>(null)
  const about = (field: RegExp) => (refused && field.test(refused) ? said : null)
  const rest = refused && FIELDS.test(refused) ? null : said
  const opener = useRef<HTMLButtonElement>(null)
  const close = () => {
    setOpen(false)
    requestAnimationFrame(() => opener.current?.focus())
  }
  return { open, setOpen, busy, setBusy, said, setSaid, refused, setRefused, about, rest, opener, close }
}

function EmailRow({ state }: { state: AccountState }) {
  const f = useForm()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const id = useId()
  const account = state.load.kind === 'ready' ? state.load.account : null

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (f.busy) return
    f.setBusy(true)
    f.setSaid(null)
    f.setRefused(null)
    const res = await post<{ email: string | null; pendingEmail: string | null }>('/api/settings/email', { email: email.trim(), password })
    f.setBusy(false)
    if (!res.ok) {
      f.setRefused(res.code ?? '')
      return f.setSaid({ tone: 'error', text: settingsError(res.code) })
    }
    state.patch(res.data)
    f.setSaid({
      tone: 'ok',
      text: res.data.pendingEmail ? `Open the link sent to ${res.data.pendingEmail} to finish.` : `Changed. Sign in with ${res.data.email} from now on.`,
    })
    setEmail('')
    setPassword('')
    f.close()
  }

  return (
    <Row
      id="email"
      label="Email"
      wide={f.open}
      hint={account?.pendingEmail ? `Waiting for you to confirm ${account.pendingEmail}.` : account?.email ?? '\u00a0'}
    >
      {!f.open && <Button ref={f.opener} disabled={!account} aria-expanded={false} onClick={() => { f.setSaid(null); f.setRefused(null); f.setOpen(true) }}>Change<span className="sr-only"> email</span></Button>}
      {f.open && (
        <form className="set-form" onSubmit={submit}>
          <div className="set-field">
            <label htmlFor={id}>New email</label>
            <input id={id} type="email" autoComplete="email" required autoFocus maxLength={254} aria-invalid={f.about(/email/) !== null || undefined} aria-describedby={f.about(/email/) ? `${id}say` : undefined} value={email} onChange={(e) => setEmail(e.target.value)} />
            <Say said={f.about(/email/)} id={`${id}say`} />
          </div>
          <PasswordField label="Your password" forgot refusal={f.about(/wrong_password/)} autoComplete="current-password" value={password} onChange={setPassword} />
          <div className="set-buttons">
            <Button type="submit" tone="main" busy={f.busy} disabled={!email.trim() || !password}>{f.busy ? 'Changing…' : 'Change email'}</Button>
            <Button tone="quiet" disabled={f.busy} onClick={() => { setEmail(''); setPassword(''); f.setSaid(null); f.close() }}>Cancel</Button>
          </div>
        </form>
      )}
      <Say said={f.rest} />
    </Row>
  )
}

function PasswordRow({ email, ready }: { email: string; ready: boolean }) {
  const f = useForm()
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (f.busy) return
    f.setBusy(true)
    f.setSaid(null)
    f.setRefused(null)
    const res = await post<{ othersSignedOut: boolean }>('/api/settings/password', { current, next })
    f.setBusy(false)
    if (!res.ok) {
      f.setRefused(res.code ?? '')
      return f.setSaid({ tone: 'error', text: settingsError(res.code) })
    }
    f.setSaid({ tone: 'ok', text: res.data.othersSignedOut ? 'Changed. Your other devices are signed out.' : 'Changed. Your other devices may still be signed in.' })
    setCurrent('')
    setNext('')
    f.close()
  }

  return (
    <Row id="password" label="Password" wide={f.open} hint="Changing it signs out your other devices.">
      {!f.open && <Button ref={f.opener} disabled={!ready} aria-expanded={false} onClick={() => { f.setSaid(null); f.setRefused(null); f.setOpen(true) }}>Change<span className="sr-only"> password</span></Button>}
      {f.open && (
        <form className="set-form" onSubmit={submit}>
          <input type="email" autoComplete="username" value={email} readOnly hidden />
          <PasswordField label="Current password" forgot refusal={f.about(/wrong_password/)} autoComplete="current-password" autoFocus value={current} onChange={setCurrent} />
          <PasswordField label="New password" note={`At least ${MIN_PASSWORD} characters.`} refusal={f.about(/(short|same|weak|leaked)_password/)} autoComplete="new-password" minLength={MIN_PASSWORD} value={next} onChange={setNext} />
          <div className="set-buttons">
            <Button type="submit" tone="main" busy={f.busy} disabled={!current || !next}>{f.busy ? 'Changing…' : 'Change password'}</Button>
            <Button tone="quiet" disabled={f.busy} onClick={() => { setCurrent(''); setNext(''); f.setSaid(null); f.close() }}>Cancel</Button>
          </div>
        </form>
      )}
      <Say said={f.rest} />
    </Row>
  )
}

function DevicesRow() {
  const [busy, setBusy] = useState(false)
  const [said, setSaid] = useState<Said | null>(null)
  async function press() {
    setBusy(true)
    setSaid(null)
    const res = await post('/api/settings/devices')
    setBusy(false)
    setSaid(res.ok ? { tone: 'ok', text: 'Signed out everywhere but here.' } : { tone: 'error', text: settingsError(res.code) })
  }
  return (
    <Row id="devices" label="Sign out other devices" hint="Everywhere except this browser.">
      <Button busy={busy} onClick={press}>{busy ? 'Signing out…' : <>Sign out<span className="sr-only"> other devices</span></>}</Button>
      <Say said={said} />
    </Row>
  )
}

function SignOutRow() {
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  const [said, setSaid] = useState<Said | null>(null)
  async function press() {
    setBusy(true)
    setSaid(null)
    const res = await post('/api/auth/signout')
    if (res.ok) {
      router.push('/')
      router.refresh()
      return
    }
    setBusy(false)
    setSaid({ tone: 'error', text: 'Couldn’t sign out. Try again.' })
  }
  return (
    <Row id="signout" label="Sign out" hint="This browser only. Your settings stay.">
      <Button busy={busy} onClick={press}>{busy ? 'Signing out…' : 'Sign out'}</Button>
      <Say said={said} />
    </Row>
  )
}
