'use client'

import { useEffect, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from 'react'
import { buckets, niceTop, type Bucket, type Metric, type RangeKey, type StatsDay } from '@/lib/stats/ranges'

const fmt = (n: number) => n.toLocaleString('en-US')
const date = (day: string, weekday = false) =>
  new Date(`${day}T00:00:00Z`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', ...(weekday ? { weekday: 'short' } : {}), timeZone: 'UTC' })
const vars = (v: Record<string, string | number>) => v as CSSProperties

const when = (b: Bucket) => (b.from === b.to ? date(b.from, true) : `${date(b.from)} to ${date(b.to)}`)

function ticks(n: number, most = 7): number[] {
  if (n <= most) return Array.from({ length: n }, (_, i) => i)
  return Array.from({ length: most }, (_, i) => Math.round((i * (n - 1)) / (most - 1)))
}

function Axis({ labels, n }: { labels: Array<{ i: number; text: string }>; n: number }) {
  return (
    <div className="stats-axis" aria-hidden="true">
      {labels.map(({ i, text }, k) => (
        <span key={i} data-end={k === 0 ? 'first' : k === labels.length - 1 ? 'last' : undefined} data-minor={k % 2 === 1 || undefined} style={{ left: `${((i + 0.5) / n) * 100}%` }}>{text}</span>
      ))}
    </div>
  )
}

export function DayBars({ days, metric, noun, rangeKey }: { days: StatsDay[]; metric: Metric; noun: [string, string]; rangeKey: RangeKey }) {
  const bars = buckets(days, metric)
  const n = bars.length
  const [at, setAt] = useState<number | null>(null)
  useEffect(() => setAt(null), [rangeKey])
  const on = at === null || at >= n ? n - 1 : at
  const top = niceTop(Math.max(0, ...bars.map((b) => b.value ?? 0)))
  const say = (b: Bucket) => (b.value === null ? 'not counted yet' : `${fmt(b.value)} ${b.value === 1 ? noun[0] : noun[1]}`)
  const point = (e: PointerEvent<HTMLDivElement>) => {
    const box = e.currentTarget.getBoundingClientRect()
    setAt(Math.min(n - 1, Math.max(0, Math.floor(((e.clientX - box.left) / box.width) * n))))
  }
  const key = (e: KeyboardEvent) => {
    const to = { ArrowLeft: on - 1, ArrowRight: on + 1, Home: 0, End: n - 1 }[e.key]
    if (to === undefined) return
    e.preventDefault()
    setAt(Math.min(n - 1, Math.max(0, to)))
  }

  return (
    <div className="stats-chart">
      <p className="stats-read" aria-hidden="true">
        <strong>{at === null && bars[on].from === bars[on].to ? 'Today' : when(bars[on])}</strong> {say(bars[on])}
      </p>
      <div className="stats-plot">
        {[1, 0.5].map((f) => <span key={f} className="stats-line" style={{ bottom: `${f * 100}%` }} aria-hidden="true">{fmt(top * f)}</span>)}
        <div
          key={rangeKey}
          className="stats-bars"
          data-tight={n > 40 || undefined}
          data-picking={at !== null || undefined}
          role="slider"
          tabIndex={0}
          aria-label={`${noun[1]} over time`}
          aria-valuemin={0}
          aria-valuemax={n - 1}
          aria-valuenow={on}
          aria-valuetext={`${when(bars[on])}: ${say(bars[on])}`}
          onPointerMove={point}
          onPointerDown={point}
          onPointerLeave={(e) => { if (e.pointerType === 'mouse') setAt(null) }}
          onKeyDown={key}
          onBlur={() => setAt(null)}
        >
          {bars.map((b, i) => (
            <span key={b.from} data-on={i === on || undefined} data-unknown={b.value === null || undefined} style={vars({ '--v': (b.value ?? 0) / top, '--i': i / n })} />
          ))}
        </div>
      </div>
      <Axis n={n} labels={ticks(n).map((i) => ({ i, text: date(bars[i].from) }))} />
    </div>
  )
}

export interface Step { id: string; label: string; value: number }

export function FunnelSteps({ steps }: { steps: Step[] }) {
  const first = steps[0].value
  const share = (v: number) => (first > 0 ? v / first : 0)
  return (
    <ol className="stats-funnel">
      {steps.map((s, i) => {
        const here = share(s.value)
        const next = i < steps.length - 1 ? share(steps[i + 1].value) : here
        const y = (v: number) => `${((1 - v) * 100).toFixed(2)}%`
        return (
          <li key={s.id}>
            <span className="stats-label">{s.label}</span>
            <span className="stats-figure" data-funnel={s.id}>{fmt(s.value)}</span>
            <span className="stats-small">{i > 0 && first > 0 ? `${Math.round(here * 100)}% of guests` : '\u00a0'}</span>
            <span className="stats-slope" style={vars({ '--n': i, '--share': here })} aria-hidden="true">
              <span style={{ clipPath: `polygon(0 ${y(here)}, 62% ${y(here)}, 100% ${y(next)}, 100% 100%, 0 100%)` }} />
            </span>
          </li>
        )
      })}
    </ol>
  )
}

export function AccountsLine({ all, shown }: { all: StatsDay[]; shown: number }) {
  let sum = 0
  const line = all.map((d) => (sum += d.signups)).slice(-shown)
  const days = all.slice(-shown)
  const n = line.length
  const top = niceTop(sum)
  const x = (i: number) => (i / n) * 100
  const y = (v: number) => 100 - (v / top) * 100
  const path = line.map((v, i) => (i === 0 ? `M0,${y(v)}` : `H${x(i).toFixed(2)}V${y(v).toFixed(2)}`)).join('') + 'H100'
  return (
    <div className="stats-chart" data-small="">
      <div className="stats-plot" role="img" aria-label={`Accounts in all, from ${line[0]} on ${date(days[0].day)} to ${line[n - 1]} today.`}>
        {[1, 0.5].map((f) => <span key={f} className="stats-line" style={{ bottom: `${f * 100}%` }}>{fmt(top * f)}</span>)}
        <svg className="stats-grow" viewBox="0 0 100 100" preserveAspectRatio="none">
          <path d={`${path}V100H0Z`} className="stats-under" />
          <path d={path} className="stats-over" vectorEffect="non-scaling-stroke" />
        </svg>
      </div>
      <Axis n={n} labels={ticks(n, 5).map((i) => ({ i, text: date(days[i].day) }))} />
    </div>
  )
}

const WEEK = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
const hourName = (h: number) => `${h % 12 || 12} ${h < 12 ? 'am' : 'pm'}`

export function HourGrid({ hours }: { hours: number[][] }) {
  const max = Math.max(1, ...hours.flat())
  let best = { d: 0, h: 0, v: 0 }
  hours.forEach((row, d) => row.forEach((v, h) => { if (v > best.v) best = { d, h, v } }))
  const people = (v: number) => `${v} ${v === 1 ? 'person' : 'people'}`
  return (
    <div className="stats-hours">
      <p className="stats-small">{best.v > 0 ? `Busiest: ${WEEK[best.d]} at ${hourName(best.h)}, ${people(best.v)}` : 'Nobody in this time'}</p>
      <div className="stats-hour-grid" role="img" aria-label={best.v > 0 ? `People by weekday and hour. Busiest: ${WEEK[best.d]} at ${hourName(best.h)}, ${people(best.v)}.` : 'Nobody in this time.'}>
        {hours.map((row, d) => (
          <div key={WEEK[d]}>
            <span>{WEEK[d]}</span>
            {row.map((v, h) => (
              <i key={h} title={`${WEEK[d]}, ${hourName(h)}: ${people(v)}`} style={vars({ '--v': v === 0 ? 0 : 0.2 + 0.8 * (v / max), '--i': h })} />
            ))}
          </div>
        ))}
      </div>
      <div className="stats-hour-names" aria-hidden="true">{[0, 6, 12, 18].map((h) => <span key={h}>{hourName(h)}</span>)}</div>
    </div>
  )
}
