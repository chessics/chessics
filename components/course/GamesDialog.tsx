'use client'

import { useEffect, useRef } from 'react'
import { X } from 'lucide-react'
import type { PathCurrent } from '@/lib/course/props'
import { useScrollLock } from '@/lib/scroll-lock'
import Crop from './Crop'
import { how } from './GameBoards'
import { plural } from './shared'

export default function GamesDialog({ chapter, open, onClose, onShow }: { chapter: PathCurrent; open: boolean; onClose: () => void;  onShow: (k: number, picture: HTMLElement, pointed: boolean) => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  useScrollLock(open)
  useEffect(() => {
    const d = ref.current
    if (open && d && !d.open) d.showModal()
    if (!open && d?.open) d.close()
  }, [open])
  const close = useRef(onClose)
  close.current = onClose
  useEffect(() => {
    const d = ref.current
    const closed = () => close.current()
    d?.addEventListener('close', closed)
    return () => d?.removeEventListener('close', closed)
  }, [])
  const { door, replay } = chapter
  const kept = door.filter(d => !d.link).length
  const linked = door.filter(d => d.link && d.gameId && !replay.some(r => r.gameId === d.gameId)).reverse()
  return (
    <dialog ref={ref} className="cp-dialog" aria-labelledby="path-games-title" onClick={e => e.target === e.currentTarget && onClose()}>
      <div className="cp-sheet">
        <header>
          <h2 id="path-games-title">{plural(chapter.games, 'game')}</h2>
          <button type="button" className="cp-close" aria-label="Close" onClick={onClose}>
            <X size={18} strokeWidth={1.75} aria-hidden="true" />
          </button>
        </header>
        <div className="cp-scroll">
          {replay.length > 0 && (
            <ul className="cp-games">
              {replay.map((b, i) => (
                <li key={`${b.gameId}:${b.ply}`}>
                  <button type="button" className="cp-press" onClick={e => onShow(i, e.currentTarget, e.detail > 0)}>
                    <Crop board={b} />
                    <b>
                      {b.moveNumber}
                      {b.san}
                    </b>{' '}
                    <span>{how(b)}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          {linked.length > 0 && (
            <ul className="path-games" aria-label="Open a game">
              {linked.map(d => (
                <li key={d.gameId}>
                  <a href={`/games/${d.gameId}/review`}>
                    <span className="path-move">Move {d.moveNumber?.replace(/\.+$/, '')}</span>
                    <span className="path-when">{how(d)}</span>
                  </a>
                </li>
              ))}
            </ul>
          )}
          {kept > 0 && <p className="cp-kept">{kept === 1 ? 'One more holds a position' : `${kept} more hold positions`} you&apos;ll play in the course.</p>}
        </div>
      </div>
    </dialog>
  )
}
