'use client'

import { ChartNoAxesColumn, ChevronLeft, ChevronRight, CircleHelp, Crosshair, Keyboard, LayoutGrid, Link2, Palette, Search, Shield, User, type LucideIcon } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import LinkedAccountsPanel from '@/components/accounts/LinkedAccountsPanel'
import { prefersReducedMotion } from '@/lib/motion'
import { searchSettings, sectionsFor, type Section, type SectionId } from '@/lib/settings/sections'
import { retrySave, usePrefs } from '@/lib/settings/store'
import AccountSection from './AccountSection'
import AnalysisSection from './AnalysisSection'
import AppearanceSection from './AppearanceSection'
import BoardSection from './BoardSection'
import DataSection from './DataSection'
import HelpSection from './HelpSection'
import { controlIn } from './landing'
import ShortcutsSection from './ShortcutsSection'
import TrainingSection from './TrainingSection'
import { useAccount, type AccountState } from './use-account'
import { useReset } from './use-reset'
import './settings-view.css'

const ICONS: Record<SectionId, LucideIcon> = {
  account: User,
  'chess-accounts': Link2,
  appearance: Palette,
  board: LayoutGrid,
  training: Crosshair,
  analysis: ChartNoAxesColumn,
  shortcuts: Keyboard,
  data: Shield,
  help: CircleHelp,
}

const FOUND_MS = 1800

export interface SettingsViewProps {
  section: SectionId | null
  onSection: (section: SectionId | null) => void
  signedIn: boolean
  linkedAccounts: boolean
}

export default function SettingsView({ section, onSection, signedIn, linkedAccounts }: SettingsViewProps) {
  const who = useMemo(() => ({ signedIn, linked: linkedAccounts }), [signedIn, linkedAccounts])
  const sections = sectionsFor(who)
  const open = sections.find((s) => s.id === section) ?? sections[0]
  const state = useAccount(signedIn)
  const [query, setQuery] = useState('')
  const found = useMemo(() => searchSettings(query, who), [query, who])
  const [target, setTarget] = useState<{ row: string } | null>(null)
  const root = useRef<HTMLDivElement>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  const list = useRef<HTMLUListElement>(null)
  const results = useRef<HTMLUListElement>(null)
  const search = useRef<HTMLInputElement>(null)

  function go(id: SectionId) {
    onSection(id)
    setTarget(null)
    const content = root.current?.querySelector<HTMLElement>('.set-content')
    content?.scrollTo?.({ top: 0 })
    requestAnimationFrame(() => { if (list.current && list.current.offsetParent === null) heading.current?.focus() })
  }

  function back() {
    const from = open.id
    onSection(null)
    requestAnimationFrame(() => root.current?.querySelector<HTMLElement>(`[data-section="${from}"]`)?.focus())
  }

  function pick(id: SectionId, row: string) {
    setQuery('')
    onSection(id)
    setTarget({ row })
  }

  useEffect(() => {
    if (!target) return
    const row = root.current?.querySelector<HTMLElement>(`[data-setting="${target.row}"]`)
    if (!row) return
    row.scrollIntoView({ block: 'center', behavior: prefersReducedMotion() ? 'auto' : 'smooth' })
    controlIn(row)?.focus({ preventScroll: true })
    row.setAttribute('data-found', '')
    const timer = setTimeout(() => row.removeAttribute('data-found'), FOUND_MS)
    return () => {
      clearTimeout(timer)
      row.removeAttribute('data-found')
    }
  }, [target, open.id])

  const [away, setAway] = useState(false)
  useEffect(() => {
    const el = heading.current
    if (!el || typeof IntersectionObserver === 'undefined') return
    const watch = new IntersectionObserver((seen) => setAway(!seen[seen.length - 1].isIntersecting), { rootMargin: '-56px 0px 0px' })
    watch.observe(el)
    return () => watch.disconnect()
  }, [open.id])

  function retry() {
    heading.current?.focus({ preventScroll: true })
    retrySave()
  }

  return (
    <div ref={root} className="set-view" data-at={section === null ? 'list' : 'section'}>
      <nav className="set-nav" aria-label="Settings sections">
        <div className="set-search" role="search">
          <Search size={15} aria-hidden />
          <input
            ref={search}
            type="search"
            placeholder="Find a setting"
            aria-label="Find a setting"
            autoComplete="off"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && found[0]) {
                e.preventDefault()
                pick(found[0].section.id, found[0].row.id)
              }
              if (e.key === 'ArrowDown' && found.length > 0) {
                e.preventDefault()
                results.current?.querySelector('button')?.focus()
              }
              if (e.key === 'Escape' && query) {
                e.preventDefault()
                e.stopPropagation()
                setQuery('')
              }
            }}
          />
        </div>
        {query.trim() ? (
          <>
            <ul
              ref={results}
              className="set-found"
              onKeyDown={(e) => {
                if (e.key === 'Escape') {
                  e.preventDefault()
                  e.stopPropagation()
                  setQuery('')
                  return search.current?.focus()
                }
                if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return
                e.preventDefault()
                const all = Array.from(e.currentTarget.querySelectorAll('button'))
                const to = all.indexOf(document.activeElement as HTMLButtonElement) + (e.key === 'ArrowDown' ? 1 : -1)
                if (to < 0) search.current?.focus()
                else all[to]?.focus()
              }}
            >
              {found.map(({ section: s, row }) => (
                <li key={row.id}>
                  <button type="button" onClick={() => pick(s.id, row.id)}>
                    <span>{row.label}</span>
                    <small>{s.label}</small>
                  </button>
                </li>
              ))}
            </ul>
            <p className="set-found-none" role="status">{found.length === 0 ? 'Nothing by that name.' : ''}</p>
            {found.length === 0 && <button type="button" className="set-link set-found-all" onClick={() => { setQuery(''); search.current?.focus() }}>Show every section</button>}
          </>
        ) : (
          <ul ref={list}>
            {sections.map((s) => {
              const Icon = ICONS[s.id]
              return (
                <li key={s.id} data-nav={s.id}>
                  <button type="button" data-section={s.id} aria-current={s.id === open.id ? 'true' : undefined} onClick={() => go(s.id)}>
                    <Icon size={17} aria-hidden />
                    <span>{s.label}</span>
                    <ChevronRight size={16} aria-hidden className="set-nav-go" />
                  </button>
                </li>
              )
            })}
          </ul>
        )}
      </nav>

      <section className="set-content" aria-labelledby="set-heading">
        <div className="set-content-in" key={open.id}>
          <header className="set-head">
            <button type="button" className="set-back" onClick={back}><ChevronLeft size={18} aria-hidden />All settings</button>
            <h3 id="set-heading" ref={heading} tabIndex={-1} className="focus-landing">{open.label}</h3>
            <p className="set-save" role="status"><SaveWords onRetry={retry} /></p>
          </header>
          {open.id === 'account' && <AccountSection state={state} />}
          {open.id === 'chess-accounts' && <div data-setting="linked"><LinkedAccountsPanel /></div>}
          {open.id === 'appearance' && <AppearanceSection />}
          {open.id === 'board' && <BoardSection />}
          {open.id === 'training' && <TrainingSection />}
          {open.id === 'analysis' && <AnalysisSection state={state} />}
          {open.id === 'shortcuts' && <ShortcutsSection />}
          {open.id === 'data' && <DataSection state={state} />}
          {open.id === 'help' && <HelpSection signedIn={signedIn} />}
          <Reset section={open} state={state} />
          {away && <SaveDock onRetry={retry} />}
        </div>
      </section>
    </div>
  )
}

function SaveWords({ onRetry }: { onRetry: () => void }) {
  const { save } = usePrefs()
  if (save === 'here-only') return <span className="set-save-failed">Saved in this browser only. <button type="button" className="set-link" onClick={onRetry}>Try again</button></span>
  return <>{save === 'saving' ? 'Saving…' : save === 'saved' ? 'Saved' : ''}</>
}

function SaveDock({ onRetry }: { onRetry: () => void }) {
  const { save } = usePrefs()
  if (save !== 'here-only') return null
  return <div className="set-dock"><p><SaveWords onRetry={onRetry} /></p></div>
}

function Reset({ section, state }: { section: Section; state: AccountState }) {
  const { changed, canUndo, press, error } = useReset(state, section.prefs, { theme: section.theme, level: section.id === 'analysis' })
  if (section.id === 'data' || section.prefs.length === 0 || (!changed && !canUndo)) return null
  return (
    <p className="set-reset">
      <span role="status">{error ? `${error} ` : changed ? '' : 'Back to defaults. '}</span>
      <button type="button" className="set-link" onClick={press}>
        {changed ? `Reset ${section.label.toLowerCase()} to defaults` : 'Undo'}
      </button>
    </p>
  )
}
