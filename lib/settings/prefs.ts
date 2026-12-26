import { isTheme, type ThemeChoice } from '@/lib/theme'

export const PREF_VALUES = {
  text: ['normal', 'large', 'larger'],
  contrast: ['normal', 'more'],
  motion: ['system', 'reduce'],
  grain: ['on', 'off'],
  board: ['walnut', 'maple', 'paper', 'green', 'mist', 'ebony'],
  pieces: ['classic', 'merida', 'chessnut', 'modern', 'fantasy', 'pixel'],
  coords: ['on', 'off'],
  lastmove: ['on', 'off'],
  dests: ['on', 'off'],
  evalbar: ['on', 'off'],
  speed: ['normal', 'fast', 'slow', 'off'],
  sound: ['off', 'quiet', 'full'],
  replay: ['normal', 'fast', 'slow'],
  intro: ['on', 'off'],
  import: ['on', 'off'],
  batch: ['25', '10', '50', '100'],
  games: ['rapid_blitz', 'all'],
  notify: ['off', 'on'],
  chime: ['off', 'quiet', 'full'],
  visits: ['on', 'off'],
} as const

export type PrefKey = keyof typeof PREF_VALUES
export type Prefs = { [K in PrefKey]: (typeof PREF_VALUES)[K][number] }

export const PREF_KEYS = Object.keys(PREF_VALUES) as PrefKey[]

export const DEFAULT_PREFS = Object.fromEntries(PREF_KEYS.map((k) => [k, PREF_VALUES[k][0]])) as unknown as Prefs

export const ROOT_PREFS = ['text', 'contrast', 'motion', 'grain', 'board', 'pieces', 'coords', 'lastmove', 'dests', 'evalbar'] as const satisfies readonly PrefKey[]

export const PREFS_STORAGE_KEY = 'chessics-prefs'

function isObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v)
}

export const DEFAULT_LEVEL = 2

export function cleanPrefs(raw: unknown): Partial<Prefs> {
  if (!isObject(raw)) return {}
  const out: Record<string, string> = {}
  for (const key of PREF_KEYS) {
    const value = raw[key]
    if (typeof value === 'string' && value !== DEFAULT_PREFS[key] && (PREF_VALUES[key] as readonly string[]).includes(value)) out[key] = value
  }
  return out as Partial<Prefs>
}

export interface StoredPrefs {
  prefs: Partial<Prefs>
  theme: ThemeChoice
  at: number
}

export function cleanStored(raw: unknown): StoredPrefs | null {
  if (!isObject(raw)) return null
  const at = typeof raw.at === 'number' && Number.isFinite(raw.at) && raw.at > 0 ? Math.floor(raw.at) : 0
  return { prefs: cleanPrefs(raw.prefs), theme: isTheme(raw.theme) ? raw.theme : 'system', at }
}

export function takesRemote(local: { at: number; owner: string | null }, remote: StoredPrefs | null, owner: string): boolean {
  if (!remote || remote.at === 0) return false
  return local.owner !== owner || remote.at > local.at
}

export const PREFS_BOOT_SCRIPT =
  `try{var p=(JSON.parse(localStorage.getItem('${PREFS_STORAGE_KEY}')||'{}')||{}).prefs||{};` +
  `[${ROOT_PREFS.map((k) => `'${k}'`).join(',')}].forEach(function(k){var v=p[k];` +
  `if(typeof v==='string'&&/^[a-z]{1,12}$/.test(v))document.documentElement.setAttribute('data-pref-'+k,v)})}catch(e){}`
