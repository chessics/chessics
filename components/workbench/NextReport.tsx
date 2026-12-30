'use client'

import Link from 'next/link'
import { useState, type CSSProperties } from 'react'
import OptionPicker from '@/components/ui/OptionPicker'

const SIZES = [25, 50, 100] as const
const FIELD = 100
const LINE = 25

export const nextSize = (current: number) => SIZES.find((n) => n > current) ?? FIELD

export default function NextReport({ id, current, filter, filters, onFilter, level, levels, onLevel, saving, saveFailed, starting, disabled, onStart }: {
  id: string
  current: number
  filter: string
  filters: readonly { value: string; label: string }[]
  onFilter: (value: string) => void
  level: number
  levels: readonly string[]
  onLevel: (level: number) => void
  saving: boolean
  saveFailed: boolean
  starting: boolean
  disabled: boolean
  onStart: (size: number) => void
}) {
  const [size, setSize] = useState<number>(nextSize(current))
  const [over, setOver] = useState<number | null>(null)
  const shown = starting ? size : over ?? size
  return (
    <section id={id} className="next" aria-labelledby="more-title" data-starting={starting ? '' : undefined}>
      <h2 id="more-title">Analyze more games</h2>
      <fieldset className="next-sizes" disabled={starting} onPointerLeave={() => setOver(null)}>
        <legend className="sr-only">How many of your newest games</legend>
        <span aria-hidden="true">Your newest</span>
        {SIZES.map((n) => (
          <label key={n} onPointerEnter={(e) => { if (e.pointerType === 'mouse') setOver(n) }}>
            <input type="radio" name="next-size" value={n} checked={size === n} onChange={() => { setSize(n); setOver(null) }} className="sr-only" />
            <span>{n}</span>
          </label>
        ))}
        <span aria-hidden="true">games</span>
      </fieldset>
      <div className="next-options">
        <OptionPicker label="Which games" value={filter} options={filters} onChange={onFilter} />
        <OptionPicker label="Written for" value={String(level)} options={levels.map((label, i) => ({ value: String(i), label: `For ${label}` }))} onChange={(v) => onLevel(Number(v))} disabled={saving} />
      </div>
      <div className="next-field" aria-hidden="true">
        {Array.from({ length: FIELD }, (_, i) => {
          const [col, row] = [i % LINE, Math.floor(i / LINE)]
          return <i key={i} data-on={i < shown ? '' : undefined} data-dark={(col + row) % 2 ? '' : undefined} style={{ '--i': col + row * 3 } as CSSProperties} />
        })}
      </div>
      <div className="next-foot">
        <button type="button" className="editorial-action" onClick={() => onStart(size)} disabled={disabled}>{starting ? 'Starting…' : `Analyze newest ${size}`}</button>
        <Link href="/analyze?older=1" className="sheet-link">Analyze older games</Link>
      </div>
      {saveFailed && <p role="alert" className="next-failed">Couldn’t save. Please try again.</p>}
    </section>
  )
}
