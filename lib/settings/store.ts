'use client'

import { useSyncExternalStore } from 'react'
import { applyThemeChoice, storedThemeChoice, THEME_STORAGE_KEY, withoutTransitions, type ThemeChoice } from '@/lib/theme'
import {
  cleanPrefs,
  cleanStored,
  DEFAULT_PREFS,
  PREFS_STORAGE_KEY,
  ROOT_PREFS,
  takesRemote,
  type PrefKey,
  type Prefs,
  type StoredPrefs,
} from './prefs'

interface Local extends StoredPrefs {
  owner: string | null
}

export type SaveState = 'idle' | 'saving' | 'saved' | 'here-only'

export const PUSH_AFTER_MS = 700

const NOTHING: Local = { prefs: {}, theme: 'system', at: 0, owner: null }

let local: Local | null = null
let full: Prefs = DEFAULT_PREFS
let snapshot: { prefs: Prefs; theme: ThemeChoice; save: SaveState } = { prefs: DEFAULT_PREFS, theme: 'system', save: 'idle' }
let save: SaveState = 'idle'
let owner: string | null = null
let timer: ReturnType<typeof setTimeout> | undefined
let push = 0
const listeners = new Set<() => void>()

function storage(): Storage | null {
  try {
    return typeof window === 'undefined' ? null : window.localStorage
  } catch {
    return null
  }
}

function read(): Local {
  if (local) return local
  if (typeof window === 'undefined') return NOTHING
  const store = storage()
  let raw: unknown = null
  try {
    raw = JSON.parse(store?.getItem(PREFS_STORAGE_KEY) ?? 'null')
  } catch {
  }
  const kept = cleanStored(raw)
  const by = (raw as { owner?: unknown } | null)?.owner
  take({ prefs: kept?.prefs ?? {}, theme: storedThemeChoice(store), at: kept?.at ?? 0, owner: typeof by === 'string' ? by : null })
  return local!
}

function take(next: Local) {
  local = next
  full = { ...DEFAULT_PREFS, ...next.prefs }
  snapshot = { prefs: full, theme: next.theme, save }
}

function tell() {
  snapshot = { prefs: full, theme: local?.theme ?? 'system', save }
  listeners.forEach((l) => l())
}

export const SAVED_FOR_MS = 2500
let fade: ReturnType<typeof setTimeout> | undefined

function setSave(next: SaveState) {
  clearTimeout(fade)
  if (next === 'saved') fade = setTimeout(() => setSave('idle'), SAVED_FOR_MS)
  if (save === next) return
  save = next
  tell()
}

function write(next: Local) {
  take(next)
  try {
    storage()?.setItem(PREFS_STORAGE_KEY, JSON.stringify({ prefs: next.prefs, at: next.at, owner: next.owner }))
  } catch {
  }
}

export function applyToRoot(prefs: Partial<Prefs>, root: HTMLElement) {
  withoutTransitions(root.ownerDocument ?? null, () => {
    for (const key of ROOT_PREFS) {
      const value = prefs[key]
      if (value === undefined || value === DEFAULT_PREFS[key]) root.removeAttribute(`data-pref-${key}`)
      else root.setAttribute(`data-pref-${key}`, value)
    }
  })
}

function change(prefs: Partial<Prefs>, theme: ThemeChoice) {
  const now = read()
  write({ prefs: cleanPrefs(prefs), theme, at: Math.max(Date.now(), now.at + 1), owner: owner ?? now.owner })
  applyToRoot(local!.prefs, document.documentElement)
  if (theme !== now.theme) applyThemeChoice(theme, document.documentElement, storage())
  queue()
  tell()
}

export function pref<K extends PrefKey>(key: K): Prefs[K] {
  read()
  return full[key]
}

export function setPref<K extends PrefKey>(key: K, value: Prefs[K]) {
  const now = read()
  if (full[key] === value) return
  change({ ...now.prefs, [key]: value }, now.theme)
}

export function setTheme(theme: ThemeChoice) {
  const now = read()
  if (now.theme !== theme) change(now.prefs, theme)
}

export function resetPrefs(keys: readonly PrefKey[], theme = false): () => void {
  const before = read()
  const prefs = { ...before.prefs }
  for (const key of keys) delete prefs[key]
  change(prefs, theme ? 'system' : before.theme)
  return () => {
    const now = read()
    const back = { ...now.prefs, ...Object.fromEntries(keys.map((k) => [k, before.prefs[k]])) }
    change(back, theme ? before.theme : now.theme)
  }
}

function queue() {
  if (!owner) return setSave('saved')
  clearTimeout(fade)
  save = 'saving'
  clearTimeout(timer)
  timer = setTimeout(() => void send(), PUSH_AFTER_MS)
}

async function send(leaving = false) {
  clearTimeout(timer)
  timer = undefined
  if (!local) return
  const mine = ++push
  const { prefs, theme, at } = local
  try {
    const res = await fetch('/api/settings/prefs', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prefs, theme, at }),
      keepalive: leaving,
    })
    if (!res.ok) throw new Error(String(res.status))
    if (mine === push && !timer) setSave('saved')
  } catch {
    if (mine === push && !timer) setSave('here-only')
  }
}

export const saveState = (): SaveState => save

export function retrySave() {
  if (!owner) return
  setSave('saving')
  void send()
}

export function meetAccount(accountId: string, remote: unknown) {
  owner = accountId
  const now = read()
  const theirs = cleanStored(remote)
  if (takesRemote(now, theirs, accountId)) {
    write({ ...theirs!, owner: accountId })
    applyToRoot(theirs!.prefs, document.documentElement)
    if (theirs!.theme !== now.theme) applyThemeChoice(theirs!.theme, document.documentElement, storage())
    tell()
  } else if (now.at > (theirs?.at ?? 0) && now.owner !== null && now.owner === accountId) {
    void send()
  } else if (now.owner !== null && now.owner !== accountId) {
    write({ ...NOTHING, owner: accountId })
    applyToRoot({}, document.documentElement)
    applyThemeChoice('system', document.documentElement, storage())
    tell()
  } else if (now.at > 0 && now.owner === null) {
    write({ ...now, owner: accountId })
    void send()
  }
}

export function meetAgain(remote: unknown) {
  if (owner) meetAccount(owner, remote)
}

export function leaveAccount() {
  owner = null
}

export function subscribePrefs(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

if (typeof window !== 'undefined') {
  window.addEventListener('storage', (e) => {
    if (e.key !== PREFS_STORAGE_KEY && e.key !== THEME_STORAGE_KEY && e.key !== null) return
    local = null
    const now = read()
    applyToRoot(now.prefs, document.documentElement)
    applyThemeChoice(now.theme, document.documentElement, null)
    tell()
  })
  window.addEventListener('pagehide', () => {
    if (timer) void send(true)
  })
}

const SERVER = { prefs: DEFAULT_PREFS, theme: 'system' as ThemeChoice, save: 'idle' as SaveState }

export function usePrefs(): { prefs: Prefs; theme: ThemeChoice; save: SaveState } {
  return useSyncExternalStore(
    subscribePrefs,
    () => {
      read()
      return snapshot
    },
    () => SERVER,
  )
}
