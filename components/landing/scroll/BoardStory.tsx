'use client'

import { useEffect, useRef, useState } from 'react'
import story from './data/story.json'
import s from './board.module.css'
import shared from './story.module.css'
import StaticBoard from './StaticBoard'
import { useCoarsePointer, useMedia, useProgress, useReducedMotion, useReducedFade, useStartWhenScrolled } from './hooks'
import { BEATS, BLUNDER_PLY, FORK_PLY, ROOT_PLY, PAINT_OFF_MAX_WIDTH, beatOpacity, storyAt, type BeatName } from './boardTimeline'
import { publishRibbon } from './ribbonStore'
import { focusCta } from './cta'
import { range } from './progress'
import type { BoardScene, ProofPiece } from './board3d'

function moveLabel(ply: number): string {
  if (ply <= 0) return 'Start'
  const m = story.moves[ply - 1]
  const n = Math.ceil(ply / 2)
  return m.color === 'w' ? `${n}.${m.san}` : `${n}…${m.san}`
}

const root = story.moves[ROOT_PLY]
const blunder = story.moves[BLUNDER_PLY - 1]
const pawn = story.moves[ROOT_PLY + 1]
const Move = ({ children }: { children: string }) => <span className={s.san}>{children}</span>
const STUCK_MS = 4000
const SOURCE = 'A real blitz game from Chess.com, June 2026. Black, rated 1781, against a 1794.'
const FINE = 'For nine moves Stockfish has the game about even.'
const THEN = 'The pawn then captures on e6 and f7, and the rook that recaptures is the one Black loses.'
const PIN = 'Then 13.Qd5 pins that rook to the king.'
const NEVER = 'Stockfish had the game about even before 9…Nxd5. After it, Black stayed worse to the end.'
const FINDS = `Chessics looks for moves like 9…${root.san} in the games you lose.`

const PAINTING = [1280, 1920, 2880].map((w) => `/landing/eakins-desktop-${w}.webp ${w}w`).join(', ')
const PAINTING_AVIF = [1280, 1920, 2880].map((w) => `/landing/eakins-desktop-${w}.avif ${w}w`).join(', ')
const PAINTING_PHONE = [640, 960, 1280].map((w) => `/landing/eakins-phone-${w}.webp ${w}w`).join(', ')
const PAINTING_PHONE_AVIF = [640, 960, 1280].map((w) => `/landing/eakins-phone-${w}.avif ${w}w`).join(', ')

export default function BoardStory() {
  const section = useRef<HTMLElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const scene = useRef<BoardScene | null>(null)
  const frame = useRef(storyAt(0))
  const beats = useRef<Partial<Record<BeatName, HTMLElement | null>>>({})
  const stage = useRef<HTMLDivElement>(null)
  const cta = useRef<HTMLButtonElement>(null)
  const paintDecided = useRef(false)
  const reduced = useReducedMotion()
  const coarse = useCoarsePointer()
  const start = useStartWhenScrolled(section, '-160px')
  const phone = useMedia(`(max-width: ${PAINT_OFF_MAX_WIDTH}px)`)
  const [otherPainting, setOtherPainting] = useState(false)
  const [ready, setReady] = useState(false)
  const [settled, setSettled] = useState(false)
  const [stuck, setStuck] = useState(false)
  const [lost, setLost] = useState(false)
  const [lite, setLite] = useState(false)
  const [stillPly, setStillPly] = useState(0)
  const [stillArrow, setStillArrow] = useState(false)
  useReducedFade(section, reduced)

  useEffect(() => {
    const n = navigator as Navigator & { connection?: { saveData?: boolean }; deviceMemory?: number }
    if (n.connection?.saveData || (typeof n.deviceMemory === 'number' && n.deviceMemory <= 4)) setLite(true)
  }, [])

  useEffect(() => {
    if (!ready) { setSettled(false); return }
    const id = window.setTimeout(() => setSettled(true), 700)
    return () => window.clearTimeout(id)
  }, [ready])

  useEffect(() => {
    if (!start || ready || reduced || lite) return
    const id = window.setTimeout(() => setStuck(true), STUCK_MS)
    return () => window.clearTimeout(id)
  }, [start, ready, reduced, lite])

  useEffect(() => {
    if (!start || reduced || lost || lite || !canvas.current) return
    const controller = new AbortController()
    const { signal } = controller
    let ro: ResizeObserver | null = null
    let io: IntersectionObserver | null = null
    import('./board3d').then(async ({ createBoardScene }) => {
      if (signal.aborted || !canvas.current) return
      const el = canvas.current
      let sc: BoardScene
      try {
        sc = await createBoardScene(el, story.pieces as ProofPiece[], {
          played: [root.from, root.to],
          ring: blunder.to,
          spotA: [root.from, root.to],
          spotB: [pawn.to, 'c6', 'e6'],
          forks: [[pawn.to, 'c6'], [pawn.to, 'e6']],
        }, {
          light: coarse, signal,
          onLost: () => { setStillArrow(frame.current.played > 0.5); setStillPly(Math.round(frame.current.ply)); setLost(true); setReady(false) },
          onSlow: () => { if (section.current) section.current.dataset.slow = '' },
        })
      } catch {
        if (!signal.aborted) setLost(true)
        return
      }
      if (signal.aborted) { sc.dispose(); return }
      scene.current = sc
      await sc.prewarm()
      if (signal.aborted) return
      const size = () => sc.resize(el.clientWidth, el.clientHeight)
      size()
      sc.set(frame.current, true)
      ro = new ResizeObserver(size)
      ro.observe(el)
      io = new IntersectionObserver((es) => sc.setVisible(es[es.length - 1].isIntersecting))
      io.observe(section.current!)
      if (process.env.NODE_ENV !== 'production') (window as unknown as { __boardScene?: BoardScene }).__boardScene = sc
      requestAnimationFrame(() => { if (!signal.aborted) setReady(true) })
    }).catch(() => { if (!signal.aborted) setLost(true) })
    return () => {
      controller.abort()
      ro?.disconnect()
      io?.disconnect()
      scene.current?.dispose()
      scene.current = null
    }
  }, [start, reduced, coarse, lost, lite])

  useEffect(() => {
    const el = canvas.current
    if (!el) return
    const restored = () => setLost(false)
    el.addEventListener('webglcontextrestored', restored)
    return () => el.removeEventListener('webglcontextrestored', restored)
  }, [reduced])

  useProgress(section, (p) => {
    const f = storyAt(p.pinned)
    const previous = frame.current
    frame.current = f
    scene.current?.set(f, beatOpacity('cta', p.pinned) > 0 && previous.ply !== f.ply)
    if (!settled || lost || lite) {
      setStillPly(Math.round(f.ply))
      setStillArrow(f.played > 0.5)
    }
    stage.current?.style.setProperty('--exit', p.exit.toFixed(4))
    stage.current?.style.setProperty('--paint', f.paint.toFixed(4))
    if (stage.current && (!paintDecided.current || p.enter < 0.7)) {
      paintDecided.current = true
      const slide = document.documentElement.dataset.heroSlide
      setOtherPainting(Boolean(slide && slide !== 'eakins'))
    }
    stage.current?.style.setProperty('--enter', range(p.enter, 0.7, 0.95).toFixed(4))
    for (const name of Object.keys(BEATS) as BeatName[]) {
      const el = beats.current[name]
      if (!el) continue
      const o = beatOpacity(name, p.pinned)
      el.style.opacity = o.toFixed(3)
      el.style.transform = `translate3d(0, ${((1 - o) * 10).toFixed(1)}px, 0)`
      el.style.visibility = o < 0.01 ? 'hidden' : 'visible'
    }
    const ctaO = beatOpacity('cta', p.pinned)
    if (cta.current) {
      cta.current.style.opacity = ctaO.toFixed(3)
      cta.current.style.visibility = ctaO < 0.01 ? 'hidden' : 'visible'
      if (ctaO > 0.5) cta.current.removeAttribute('inert')
      else cta.current.setAttribute('inert', '')
    }
    const label = Math.round(f.ply) === ROOT_PLY && f.played > 0.5 ? moveLabel(ROOT_PLY + 1) : moveLabel(Math.round(f.ply))
    publishRibbon({ ply: f.ply, turn: f.turn, label })
  }, !reduced)

  const beat = (name: BeatName) => (el: HTMLElement | null) => { beats.current[name] = el }
  const still = !reduced && (lost || lite || (stuck && !settled))

  return (
    <section ref={section} className={s.boardStory} data-section="board" data-paint-off={phone || otherPainting ? '' : undefined} aria-labelledby="story-descent" data-ready={ready || undefined} data-lost={lost || lite || undefined}>
      {process.env.NODE_ENV === 'development' && (
        <span id="chessboard" aria-hidden="true" style={{ position: 'absolute', top: 'calc((100% - 100vh) * .14)' }} />
      )}
      <div className={shared.srOnly}>
        <h2 id="story-descent">One game, move by move.</h2>
        <p>{SOURCE}</p>
        <p>{FINE}</p>
        <p>On move 13 Black plays {`13…${blunder.san}`}. By move 16, Black has lost a rook for a bishop.</p>
        <p>Rewind. The slide began four moves before the blunder, with {`9…${root.san}`}.</p>
        <p>After {`10.${pawn.san}`} the pawn hits the knight and the bishop at once. {THEN} {PIN}</p>
        <p>{NEVER}</p>
        <p>{FINDS}</p>
      </div>

      <div ref={stage} className={s.boardStage}>
        <div className={s.canvasWrap} aria-hidden="true">
          <div className={s.paintLayer}>
            <picture>
              <source media="(max-width: 760px)" type="image/avif" sizes="100vw" srcSet={PAINTING_PHONE_AVIF} />
              <source media="(max-width: 760px)" type="image/webp" sizes="100vw" srcSet={PAINTING_PHONE} />
              <source type="image/avif" sizes="100vw" srcSet={PAINTING_AVIF} />
              {/* eslint-disable-next-line @next/next/no-img-element -- the hero's own art-directed picture, cached */}
              <img src="/landing/eakins-desktop-1920.webp" srcSet={PAINTING} sizes="100vw" alt="" loading="lazy" decoding="async" draggable={false} />
            </picture>
          </div>
          {!reduced && <div className={s.canvasFade}><canvas ref={canvas} className={s.canvas} /></div>}
          {still && (
            <div className={s.stillFade}>
              <div className={s.stageStill}>
                <StaticBoard
                  fen={story.fens[stillPly]}
                  orientation="black"
                  coords
                  highlight={stillPly === BLUNDER_PLY ? blunder.to : undefined}
                  arrows={stillPly === ROOT_PLY && stillArrow ? [{ from: root.from, to: root.to, kind: 'played' }] : stillPly === FORK_PLY ? [{ from: pawn.to, to: 'c6', kind: 'played' }, { from: pawn.to, to: 'e6', kind: 'played' }] : []}
                />
              </div>
            </div>
          )}
          <div className={s.poolGlow} />
          <div className={s.scrim} />
        </div>

        <div className={s.beats} aria-hidden="true">
          <p ref={beat('title')} className={`${s.beat} ${s.beatTitle}`}>One game, move by move.</p>
          <p ref={beat('game')} className={`${s.beat} ${s.beatSource}`}>{SOURCE}</p>
          <p ref={beat('fine')} className={s.beat}>{FINE}</p>
          <p ref={beat('blunder')} className={s.beat}>
            <span className={s.redWord}><Move>{`13…${blunder.san}`}</Move>.</span> By move 16, Black has lost a rook for a bishop.
          </p>
          <p ref={beat('rewind')} className={`${s.beat} ${s.beatRewind}`}>
            <span className={s.rewindWord}>Rewind</span>
            <span className={s.beatSmall}>Back past the blunder, to where the slide began.</span>
          </p>
          <p ref={beat('root')} className={s.beat}>
            The slide began four moves before the blunder, with <span className={s.redWord}><Move>{`9…${root.san}`}</Move>.</span>
          </p>
          <p ref={beat('why')} className={s.beat}>
            After <Move>{`10.${pawn.san}`}</Move> the pawn hits the knight and the bishop at once.
            <span className={s.beatSmall}>{THEN} {PIN}</span>
          </p>
          <p ref={beat('never')} className={s.beat}>{NEVER}</p>
          <div ref={beat('cta')} className={s.beat}>
            <span>Chessics looks for moves like <Move>{`9…${root.san}`}</Move> in the games you lose.</span>
          </div>
        </div>
        <button ref={cta} type="button" className={s.inlineCta} onClick={focusCta} data-cta="board">Find it in your games</button>

        <div className={s.ribbonBand} aria-hidden="true">
          <div className={s.ribbon} data-ribbon-home="" />
        </div>
      </div>

      <div className={s.stillBoards}>
        <p className={s.stillTitle} data-fade="">One game, move by move.</p>
        <p className={s.stillLine} data-fade="">{SOURCE} {FINE}</p>
        <figure data-fade="">
          <StaticBoard fen={story.fens[BLUNDER_PLY]} orientation="black" coords highlight={blunder.to} label={`The position after 13…${blunder.san}: the black king on f8, highlighted in soft red.`} />
          <figcaption>Move 13. The king steps to f8, and by move 16 Black has lost a rook for a bishop.</figcaption>
        </figure>
        <figure data-fade="">
          <StaticBoard
            fen={story.fens[ROOT_PLY]}
            orientation="black"
            coords
            arrows={[{ from: root.from, to: root.to, kind: 'played' }]}
            label="The position before Black's 9th move. A red arrow from f6 to d5 is 9…Nxd5, the move played."
          />
          <figcaption>The slide began four moves before the blunder, with 9…Nxd5. After 10.exd5 the pawn hits the knight and the bishop at once. {THEN} {PIN}</figcaption>
        </figure>
      </div>
    </section>
  )
}
