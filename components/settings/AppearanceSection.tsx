'use client'

import { useEffect, useState } from 'react'
import type { ThemeChoice } from '@/lib/theme'
import { setPref, setTheme, usePrefs } from '@/lib/settings/store'
import { Group, SwitchRow, TilesRow, type Option } from './controls'

const THEMES: readonly Option<ThemeChoice>[] = [
  { value: 'system', label: 'System' },
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
]
const SIZES = [
  { value: 'normal', label: 'Normal' },
  { value: 'large', label: 'Large' },
  { value: 'larger', label: 'Larger' },
] as const

function Page({ mode }: { mode: 'light' | 'dark' }) {
  return (
    <span className="set-mini" data-mode={mode}>
      <i className="set-mini-bar" />
      <i className="set-mini-title" />
      <i className="set-mini-line" />
      <i className="set-mini-line" />
      <i className="set-mini-board" />
    </span>
  )
}

export default function AppearanceSection() {
  const { prefs, theme } = usePrefs()
  const [device, setDevice] = useState<'light' | 'dark' | null>(null)
  const [deviceStill, setDeviceStill] = useState(false)
  useEffect(() => {
    const light = window.matchMedia('(prefers-color-scheme: light)')
    const still = window.matchMedia('(prefers-reduced-motion: reduce)')
    const read = () => {
      setDevice(light.matches ? 'light' : 'dark')
      setDeviceStill(still.matches)
    }
    read()
    light.addEventListener?.('change', read)
    still.addEventListener?.('change', read)
    return () => {
      light.removeEventListener?.('change', read)
      still.removeEventListener?.('change', read)
    }
  }, [])

  return (
    <>
      <Group>
        <TilesRow
          id="theme"
          label="Theme"
          kind="theme"
          hint={theme === 'system' && device ? `Follows your device, which is ${device} right now.` : 'System follows your device.'}
          value={theme}
          options={THEMES}
          onChange={setTheme}
          picture={(t) => (t === 'system' ? <><Page mode="light" /><Page mode="dark" /></> : <Page mode={t} />)}
        />
        <TilesRow id="text" label="Text size" kind="text" value={prefs.text} options={SIZES} onChange={(v) => setPref('text', v)} picture={(v) => <span data-size={v}>Aa</span>} />
      </Group>
      <Group title="Comfort">
        <SwitchRow id="contrast" label="Stronger contrast" hint="Bolder text, clearer lines, no shade at the page’s edges." checked={prefs.contrast === 'more'} onChange={(on) => setPref('contrast', on ? 'more' : 'normal')} />
        <SwitchRow
          id="motion"
          label="Less motion"
          hint={deviceStill ? 'Your device already asks for less motion, so it’s on.' : 'Pages and pieces change without sliding.'}
          checked={deviceStill || prefs.motion === 'reduce'}
          disabled={deviceStill}
          onChange={(on) => setPref('motion', on ? 'reduce' : 'system')}
        />
        <SwitchRow id="grain" label="Paper texture" hint="The faint grain behind every page." checked={prefs.grain === 'on'} onChange={(on) => setPref('grain', on ? 'on' : 'off')} />
      </Group>
    </>
  )
}
