'use client'

import { useEffect, useId, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { inTen, percent, players, ratings, shareWords, type Found, type PlayedHere } from '@/lib/maia/near-you'
import './near-you.css'

const PAWN = 'M22.5 9a4 4 0 0 0-3.22 6.38C17.33 16.5 16 18.59 16 21c0 2.03.94 3.84 2.41 5.03-3 1.06-7.41 5.55-7.41 13.47h23c0-7.92-4.41-12.41-7.41-13.47C28.06 24.84 29 23.03 29 21c0-2.41-1.33-4.5-3.28-5.62A4 4 0 0 0 22.5 9z'

function Near({ band, before, after, about, kind, children }: {
  band: number; before: ReactNode; after: string; about: string; kind: 'found' | 'played'; children: ReactNode
}) {
  const [open, setOpen] = useState(false)
  const id = useId()
  const [said, setSaid] = useState(about)
  if (said !== about) { setSaid(about); setOpen(false) }
  const block = useRef<HTMLDivElement>(null)
  const note = useRef<HTMLParagraphElement>(null)
  useEffect(() => { if (open) note.current?.scrollIntoView({ block: 'nearest' }) }, [open])
  useEffect(() => {
    if (!open) return
    const away = (e: Event) => {
      if (e instanceof KeyboardEvent ? e.key === 'Escape' : !block.current?.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('pointerdown', away)
    document.addEventListener('keydown', away)
    return () => { document.removeEventListener('pointerdown', away); document.removeEventListener('keydown', away) }
  }, [open])
  return (
    <div ref={block} className="near" data-near={kind} onBlur={e => { if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) setOpen(false) }}>
      {kind === 'found' && children}
      <p className="near-line">{before} <button type="button" aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}>{players(band)}</button> {after}</p>
      <p ref={note} id={id} className="near-about" role="note" hidden={!open}>{about}</p>
      {kind === 'played' && children}
    </div>
  )
}

export default function NearYou({ near: { p, band } }: { near: Found }) {
  const n = inTen(p)
  return (
    <Near kind="found" band={band} before={<b>{shareWords(p)}</b>} after="get this right."
      about={`Maia, a computer model of how people play, estimates ${percent(p)} for players rated ${ratings(band)}. Right means any move about as good as the best.`}>
      <span className="near-pawns" aria-hidden="true">
        {Array.from({ length: 10 }, (_, i) => (
          <svg key={`${p} ${i}`} viewBox="10 8 25 32" data-on={i < n || undefined} style={{ '--i': i } as CSSProperties}><path d={PAWN} /></svg>
        ))}
      </span>
    </Near>
  )
}

export function PlayedNearYou({ near, better, you, top }: { near: PlayedHere; better: string; you: string; top: string | null }) {
  const rows = [
    { kind: 'better', move: better, who: 'Better', p: near.better },
    ...(near.others !== null ? [{ kind: 'others', move: 'Other good moves', who: '', p: near.others }] : []),
    { kind: 'you', move: you, who: 'Your move', p: near.you },
    ...(near.top && top ? [{ kind: 'top', move: top, who: 'Not as good', p: near.top.p }] : []),
  ].sort((a, b) => b.p - a.p)
  if (near.rest !== null) rows.push({ kind: 'rest', move: 'Everything else', who: '', p: near.rest })
  return (
    <Near kind="played" band={near.band} before="What" after="play here"
      about={`Maia, a computer model of how people play, estimates this for players rated ${ratings(near.band)}. Good means about as good as the best move.`}>
      <ol>
        {rows.map(r => (
          <li key={`${r.kind} ${r.p}`} data-row={r.kind}>
            <span>{r.kind === 'others' || r.kind === 'rest' ? r.move : <b>{r.move}</b>}{r.who && ` ${r.who}`}</span>
            <i aria-hidden="true"><i style={{ '--p': r.p } as CSSProperties} /></i>
            <strong>{percent(r.p)}</strong>
          </li>
        ))}
      </ol>
    </Near>
  )
}
