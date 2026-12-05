'use client'

import { useEffect, useRef, type ReactNode, type RefObject } from 'react'
import type { Incident } from '@/lib/review/incident'
import { LitProse, type LitSquares } from '@/components/board/lit-squares'
import { takeFocusIfLost } from '@/components/training/focus'

export interface IncidentChance {
  replyPly: number
  moveNumber: number
  sentence: string
}

export interface IncidentReportProps {
  incident: Incident | null
  chances: readonly IncidentChance[]
  hasPly: (ply: number) => boolean
  lit: LitSquares
  showPositionBefore: (ply: number, brush: string) => void
  replayHref?: string | null
  atIncident?: boolean
  sanAt?: (ply: number) => string | null
  scanStop?: number | null
  walk?: { open: boolean; onOpen: () => void; openerRef: RefObject<HTMLButtonElement> } | null
  maiaSlot?: ReactNode
}

export default function IncidentReport({
  incident, chances, hasPly, lit, showPositionBefore, replayHref, atIncident = false, sanAt, scanStop, walk, maiaSlot,
}: IncidentReportProps) {
  const titleRef = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    if (atIncident) takeFocusIfLost(titleRef.current, document.activeElement, document)
  }, [atIncident])

  if (!incident && chances.length === 0 && !maiaSlot) return null
  return (
    <section
      className="review-incident"
      data-testid="incident-report"
      data-tone={incident?.tone ?? undefined}
      data-ply={incident?.ply}
      data-scan={scanStop === undefined ? 'waiting' : 'stopped'}
      aria-labelledby={incident ? 'incident-title' : undefined}
      aria-label={incident ? undefined : 'What happened'}
    >
      {incident && (
        <div className="review-incident-main">
          <h2 id="incident-title" ref={titleRef} tabIndex={atIncident ? -1 : undefined}
            className={`review-incident-title${atIncident ? ' focus-landing' : ''}`}>
            {incident.title}
          </h2>
          <p className="review-incident-move">{incident.san}</p>
          {incident.sentences.map(sentence => (
            <p key={sentence} className="review-incident-sentence"><LitProse text={sentence} lit={lit} /></p>
          ))}
          {incident.slide && (
            <div className="review-incident-slide" data-testid="incident-slide">
              <p className="review-incident-sentence"><LitProse text={incident.slide.sentence} lit={lit} /></p>
              <div className="review-incident-slide-moves">
                <button type="button" onClick={() => showPositionBefore(incident.slide!.root.ply, 'chain_root')}>
                  Show {incident.slide.root.san}
                </button>
                <span aria-hidden="true">→</span>
                <button type="button" data-slide="blunder" onClick={() => showPositionBefore(incident.slide!.blunder.ply, 'chain_blunder')}>
                  Show {incident.slide.blunder.san}
                </button>
              </div>
            </div>
          )}
          <div className="review-moment-actions">
            {walk && (
              <button ref={walk.openerRef} type="button" className="editorial-action" aria-expanded={walk.open}
                aria-controls={walk.open ? 'review-walk' : undefined} onClick={walk.onOpen}>
                Show me what happened
              </button>
            )}
            {!atIncident && (
              <button type="button" className={walk ? 'review-incident-link' : 'editorial-action'}
                onClick={() => showPositionBefore(incident.ply, incident.brush)}>
                Show the position before {incident.san}
              </button>
            )}
            {replayHref && <a href={replayHref}>Play on from move {incident.moveNumber}</a>}
          </div>
        </div>
      )}

      {chances.length > 0 && (
        <section className="review-chances" aria-labelledby="review-chances-title">
          <h2 id="review-chances-title">Chances you missed</h2>
          <ul className="space-y-2">
            {chances.map(chance => (
              <li key={chance.replyPly} className="text-sm text-text">
                <p><LitProse text={chance.sentence} lit={lit} /></p>
                {hasPly(chance.replyPly) && (
                  <button type="button" className="min-h-11 text-gold underline"
                    onClick={() => showPositionBefore(chance.replyPly, 'chain_blunder')}>
                    {sanAt?.(chance.replyPly) ? `Show ${sanAt(chance.replyPly)}, move ${chance.moveNumber}` : `Show move ${chance.moveNumber}`}
                  </button>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="review-incident-maia" data-slot="maia" hidden={!maiaSlot}>{maiaSlot}</div>
    </section>
  )
}
