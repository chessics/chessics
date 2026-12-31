import type { PrefKey } from './prefs'

export type SectionId = 'account' | 'chess-accounts' | 'appearance' | 'board' | 'training' | 'analysis' | 'shortcuts' | 'data' | 'help'

export interface SettingRow {
  id: string
  label: string
  words?: string
  signedIn?: true
}

export interface Section {
  id: SectionId
  label: string
  rows: readonly SettingRow[]
  prefs: readonly PrefKey[]
  theme?: true
}

export const SECTIONS: readonly Section[] = [
  {
    id: 'account',
    label: 'Account',
    prefs: [],
    rows: [
      { id: 'email', label: 'Email', words: 'address login change', signedIn: true },
      { id: 'password', label: 'Password', words: 'change security login', signedIn: true },
      { id: 'signout', label: 'Sign out', words: 'log out logout leave this browser device', signedIn: true },
      { id: 'devices', label: 'Sign out other devices', words: 'everywhere all log out sessions security phone', signedIn: true },
    ],
  },
  {
    id: 'chess-accounts',
    label: 'Chess accounts',
    prefs: [],
    rows: [{ id: 'linked', label: 'Linked accounts', words: 'chess.com chesscom lichess username add remove link switch import', signedIn: true }],
  },
  {
    id: 'appearance',
    label: 'Appearance',
    prefs: ['text', 'contrast', 'motion', 'grain'],
    theme: true,
    rows: [
      { id: 'theme', label: 'Theme', words: 'dark light mode system night colour color' },
      { id: 'text', label: 'Text size', words: 'font bigger larger zoom accessibility' },
      { id: 'contrast', label: 'Stronger contrast', words: 'accessibility readable bold colours colors' },
      { id: 'motion', label: 'Less motion', words: 'animation reduce accessibility' },
      { id: 'grain', label: 'Paper texture', words: 'grain noise background' },
    ],
  },
  {
    id: 'board',
    label: 'Board',
    prefs: ['board', 'pieces', 'coords', 'lastmove', 'dests', 'evalbar', 'speed', 'sound'],
    rows: [
      { id: 'board', label: 'Squares', words: 'board theme style wood colour color green walnut maple paper mist ebony' },
      { id: 'pieces', label: 'Pieces', words: 'set style classic merida chessnut modern fantasy pixel' },
      { id: 'coords', label: 'Coordinates', words: 'letters numbers files ranks notation' },
      { id: 'lastmove', label: 'Last move', words: 'highlight squares' },
      { id: 'dests', label: 'Legal moves', words: 'dots hints show destinations' },
      { id: 'evalbar', label: 'Evaluation bar', words: 'eval engine advantage review hide' },
      { id: 'speed', label: 'Piece speed', words: 'animation fast slow slide off' },
      { id: 'sound', label: 'Move sounds', words: 'audio volume mute noise quiet' },
    ],
  },
  {
    id: 'training',
    label: 'Training',
    prefs: ['intro', 'replay'],
    rows: [
      { id: 'intro', label: 'Opponent’s last move', words: 'play show previous before' },
      { id: 'replay', label: 'Replay speed', words: 'fast slow miss line' },
      { id: 'schedule', label: 'When positions come back', words: 'spacing repetition days week learned schedule return' },
      { id: 'again', label: 'Training introduction', words: 'show again help how reset' },
      { id: 'ladder', label: 'Waiting puzzles', words: 'difficulty reset restart level lichess start over' },
    ],
  },
  {
    id: 'analysis',
    label: 'Analysis',
    prefs: ['import', 'batch', 'games', 'notify', 'chime'],
    rows: [
      { id: 'import', label: 'Find new games', words: 'import automatic sync auto refresh', signedIn: true },
      { id: 'batch', label: 'Games in an analysis', words: 'number batch size 10 25 50 100 default', signedIn: true },
      { id: 'games', label: 'Which games', words: 'rapid blitz bullet time control all older', signedIn: true },
      { id: 'level', label: 'Reports written for', words: 'level beginner club advanced coaching wording', signedIn: true },
      { id: 'notify', label: 'Notify me', words: 'notification when done alert browser push finished ready notify notifications' },
      { id: 'chime', label: 'Play a sound', words: 'chime when done volume bell alert finished ready audio' },
    ],
  },
  {
    id: 'shortcuts',
    label: 'Shortcuts',
    prefs: [],
    rows: [
      { id: 'keys-train', label: 'Training keys', words: 'keyboard shortcuts hotkeys enter arrows' },
      { id: 'keys-replay', label: 'Replay keys', words: 'keyboard shortcuts hotkeys space pause' },
      { id: 'keys-review', label: 'Game review keys', words: 'keyboard shortcuts hotkeys arrows start end' },
      { id: 'keys-reports', label: 'Report keys', words: 'keyboard shortcuts hotkeys arrows' },
      { id: 'keys-games', label: 'Game library keys', words: 'keyboard shortcuts hotkeys library arrows' },
    ],
  },
  {
    id: 'data',
    label: 'Your data',
    prefs: ['visits'],
    rows: [
      { id: 'export-games', label: 'Your games', words: 'download export pgn backup data', signedIn: true },
      { id: 'export-all', label: 'Everything you did here', words: 'download export json backup data privacy', signedIn: true },
      { id: 'visits', label: 'Count my visits', words: 'privacy analytics tracking cookies' },
      { id: 'keeps', label: 'What Chessics keeps', words: 'privacy stored data policy' },
      { id: 'reset', label: 'Reset all settings', words: 'defaults restore start over undo' },
      { id: 'delete', label: 'Delete account', words: 'remove close erase privacy data', signedIn: true },
    ],
  },
  {
    id: 'help',
    label: 'Help',
    prefs: [],
    rows: [
      { id: 'how', label: 'How Chessics works', words: 'about faq explain privacy' },
      { id: 'contact', label: 'Ask a question', words: 'contact email support help write message' },
      { id: 'report-problem', label: 'Report a problem', words: 'bug broken feedback contact support issue idea suggestion missing' },
      { id: 'privacy', label: 'Privacy policy', words: 'data gdpr legal terms cookies' },
      { id: 'source', label: 'Source code', words: 'github open licence license' },
    ],
  },
]

export interface Who {
  signedIn: boolean
  linked: boolean
}

export function isSection(value: unknown): value is SectionId {
  return SECTIONS.some((s) => s.id === value)
}

export function sectionsFor({ linked }: Who): readonly Section[] {
  return SECTIONS.filter((s) => s.id !== 'chess-accounts' || linked)
}

export interface Found {
  section: Section
  row: SettingRow
}

const wordsOf = (s: string) => s.toLowerCase().split(/[^a-z0-9.]+/).filter(Boolean)

const FILLER = new Set(['a', 'an', 'the', 'my', 'me', 'i', 'to', 'of', 'on', 'off', 'turn', 'how', 'do', 'change'])

export function searchSettings(query: string, who: Who): Found[] {
  const every = wordsOf(query)
  const telling = every.filter((w) => !FILLER.has(w))
  const typed = telling.length > 0 ? telling : every
  if (typed.length === 0) return []
  const near: Found[] = []
  const far: Found[] = []
  for (const section of sectionsFor(who)) {
    for (const row of section.rows) {
      if (row.signedIn && !who.signedIn) continue
      const label = wordsOf(row.label)
      const all = [...label, ...wordsOf(section.label), ...wordsOf(row.words ?? '')]
      if (!typed.every((t) => all.some((w) => w.startsWith(t)))) continue
      ;(typed.every((t) => label.some((w) => w.startsWith(t))) ? near : far).push({ section, row })
    }
  }
  return [...near, ...far]
}
