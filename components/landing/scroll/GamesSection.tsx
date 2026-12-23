'use client'

import { useRef } from 'react'
import games from './data/games.json'
import proof from './data/proof.json'
import wall from './data/wall.json'
import s from './games.module.css'
import shared from './story.module.css'
import { useNear, useProgress, useReducedMotion, useReducedFade } from './hooks'
import { range, easeOut } from './progress'

const MAX_PLIES = Math.max(...games.map((g) => g.evals.length))
const TOTAL_MOVES = games.reduce((n, g) => n + Math.ceil((g.evals.length - 1) / 2), 0)
const FIRST_MOVES = Math.ceil((games[0].evals.length - 1) / 2)
const SH = 40
const y = (cp: number) => SH / 2 - Math.tanh(cp / 300) * (SH / 2 - 3)
const xFrac = (ply: number) => ply / (MAX_PLIES - 1)

function stripPath(evals: number[]) {
  return evals.map((cp, i) => `${i ? 'L' : 'M'} ${(xFrac(i) * 1000).toFixed(1)} ${y(cp).toFixed(1)}`).join(' ')
}

const LIT = games.map((g, i) => (g.roots.length ? i : -1)).filter((i) => i >= 0)
const BATCH = proof.order.length
const SLIDES = proof.slideGames.length
const MARKS = proof.order.map((id) => proof.slideGames.includes(id))
export const STUDY = 'Two in three lost games turn on one blunder. One in five turns earlier, on a quieter move.'
export const STUDY_SOURCE = 'Lichess games, October 2026.'
const wallLine = (line: number[]) => line.map((cp, i) => `${((i / Math.max(1, line.length - 1)) * 100).toFixed(1)},${(20 - Math.tanh(cp / 300) * 16).toFixed(1)}`).join(' ')

const lineOpacity = (t: number, a: number, b: number, w = 0.035) =>
  Math.min(a <= 0 ? 1 : range(t, a, a + w), b >= 1 ? 1 : 1 - range(t, b - w, b))

export const BEATS = {
  scan: [0.02, 0.17],
  marks: [0.15, 0.21],
  shared: [0.22, 0.27],
  collapse: [0.31, 0.37],
  fill: [0.38, 0.51],
  sort: [0.56, 0.64],
} as const
export const LINE_WINDOWS: ReadonlyArray<readonly [number, number]> = [[0, 0.3], [0.31, 0.53], [0.535, 0.76], [0.76, 1.01]]

export function gamesFrame(t: number) {
  const [sa, sb] = BEATS.scan
  const scan = easeOut(range(t, sa, sb))
  const marks = range(t, ...BEATS.marks)
  const shared = range(t, ...BEATS.shared)
  const collapse = range(t, ...BEATS.collapse)
  const fill = range(t, ...BEATS.fill)
  const sort = easeOut(range(t, ...BEATS.sort))
  const ghost = range(t, BEATS.collapse[1], BEATS.fill[0] + 0.02)
  const lines = LINE_WINDOWS.map(([a, b]) => lineOpacity(t, a, b))
  const counterOpacity = Math.min(range(t, 0.02, 0.06), Math.max(1 - range(t, BEATS.collapse[0] - 0.04, BEATS.collapse[0]), range(t, BEATS.fill[0], BEATS.fill[0] + 0.03)))
  const fifty = t >= BEATS.collapse[1]
  const n = Math.max(1, Math.round(fill * BATCH))
  const counterText = fifty ? `${n} ${n === 1 ? 'game' : 'games'}` : `${Math.round(FIRST_MOVES + scan * (TOTAL_MOVES - FIRST_MOVES)).toLocaleString('en-US')} moves in ten games`
  return { scan, marks, shared, collapse, fill, sort, ghost, lines, counterOpacity, counterText }
}

export const LINES = [
  'Each blunder gets a red mark. The move where its slide began gets a hollow one.',
  'Reading 50 games from one player, in the order played.',
  `In ${SLIDES} of these ${BATCH} games, a smaller slip came first, then the blunder.`,
  STUDY,
]

export default function GamesSection() {
  const section = useRef<HTMLElement>(null)
  const stage = useRef<HTMLDivElement>(null)
  const counter = useRef<HTMLParagraphElement>(null)
  const lines = useRef<Array<HTMLParagraphElement | null>>([])
  const near = useNear(section, '1600px')
  const reduced = useReducedMotion()
  useReducedFade(section, reduced)

  useProgress(section, (p) => {
    const el = stage.current
    if (!el) return
    const f = gamesFrame(p.pinned)
    el.style.setProperty('--scan', f.scan.toFixed(4))
    el.style.setProperty('--marks', f.marks.toFixed(3))
    el.style.setProperty('--shared', f.shared.toFixed(3))
    el.style.setProperty('--collapse', f.collapse.toFixed(3))
    el.style.setProperty('--fill', f.fill.toFixed(4))
    el.style.setProperty('--sort', f.sort.toFixed(4))
    el.style.setProperty('--ghost', f.ghost.toFixed(3))
    lines.current.forEach((ln, i) => {
      if (!ln) return
      const o = f.lines[i]
      ln.style.opacity = o.toFixed(3)
      ln.style.transform = `translate3d(0, ${((1 - o) * 8).toFixed(1)}px, 0)`
    })
    const c = counter.current
    if (c) {
      c.style.opacity = f.counterOpacity.toFixed(3)
      const num = c.firstElementChild as HTMLElement | null
      if (num && num.textContent !== f.counterText) num.textContent = f.counterText
    }
  }, !reduced)

  return (
    <section ref={section} className={s.games} data-section="games" aria-labelledby="games-title">
      <div ref={stage} className={s.gamesStage}>
        <header className={`${s.gamesHead} ${shared.gamesHead}`}>
          <h2 id="games-title" className={shared.folderTitle} data-fade="">Stockfish checks every move.</h2>
          <p ref={counter} className={s.gamesCount} aria-hidden="true">
            <span>{TOTAL_MOVES.toLocaleString('en-US')} moves in ten games</span>
          </p>
        </header>

        <ol className={s.strips} data-fade="" aria-label="Ten games, each drawn as its evaluation from the player's side">
          {games.map((g, i) => {
            const w = xFrac(g.evals.length - 1)
            const path = near || i === 0 ? stripPath(g.evals) : null
            const area = path && `${path} L ${(w * 1000).toFixed(1)} ${SH / 2} L 0 ${SH / 2} Z`
            return (
              <li key={i} className={s.strip} data-lit={LIT.includes(i) || undefined} data-first={i === 0 || undefined} data-row-first={i === 0 || undefined} style={{ ['--i' as string]: i, ['--w' as string]: w }}>
                <span className={s.stripLabel}>{i === 0 ? 'This game' : `Game ${String(i + 1).padStart(2, '0')}`}</span>
                <svg viewBox={`0 0 1000 ${SH}`} preserveAspectRatio="none" className={s.stripSvg} aria-hidden="true">
                  <defs>
                    <clipPath id={`up-${i}`}><rect x="0" y="0" width="1000" height={SH / 2} /></clipPath>
                    <clipPath id={`down-${i}`}><rect x="0" y={SH / 2} width="1000" height={SH / 2} /></clipPath>
                  </defs>
                  <line x1="0" x2={w * 1000} y1={SH / 2} y2={SH / 2} className={s.stripZero} />
                  {area && <path d={area} clipPath={`url(#up-${i})`} className={s.stripUp} />}
                  {area && <path d={area} clipPath={`url(#down-${i})`} className={s.stripDown} />}
                  {path && <path d={path} className={s.stripLine} vectorEffect="non-scaling-stroke" />}
                </svg>
                {g.roots.map((ply) => (
                  <i key={`r${ply}`} className={s.rootTick} style={{ left: `calc(var(--strip-x) + var(--strip-w) * ${xFrac(ply - 1).toFixed(5)})` }} />
                ))}
                {g.blunders.map((ply) => (
                  <i key={ply} className={s.blunderMark} style={{ left: `calc(var(--strip-x) + var(--strip-w) * ${xFrac(ply).toFixed(5)})`, top: `${((y(g.evals[ply]) / SH) * 100).toFixed(3)}%` }} />
                ))}
                <span className={shared.srOnly}>{`${i === 0 ? 'The game above' : `Game ${i + 1}`}: ${Math.ceil((g.evals.length - 1) / 2)} moves, ${g.blunders.length} ${g.blunders.length === 1 ? 'blunder' : 'blunders'}.`}</span>
              </li>
            )
          })}
        </ol>

        <div className={s.batch} data-fade="" aria-hidden="true">
          {MARKS.map((red, i) => (
            <i key={i} className={s.batchMark} data-red={red || undefined} data-wall-id={red ? proof.order[i] : undefined} style={{ ['--i' as string]: i, ['--n' as string]: BATCH }}>
              <svg viewBox="0 0 100 40" preserveAspectRatio="none">
                <line x1="0" x2="100" y1="20" y2="20" />
                {near && wall[i].line.length > 1 && <polyline points={wallLine(wall[i].line)} vectorEffect="non-scaling-stroke" />}
              </svg>
            </i>
          ))}
        </div>
        <p className={shared.srOnly}>{`A wall of ${BATCH} games from one player; ${SLIDES} of them, in red, hold a smaller slip that came before a blunder.`}</p>

        <div className={s.gamesCopy} data-games-copy="">
          {LINES.map((l, i) => (
            <p key={i} ref={(el) => { lines.current[i] = el }} className={s.gamesLine} data-fade="">
              {i === 2 ? (<>In <span className={s.redCount}>{SLIDES}</span> of these {BATCH} games, a smaller slip came first, then the blunder.</>)
                : i === 3 ? (<>{l} <span className={s.gamesSource}>{STUDY_SOURCE}</span></>) : l}
            </p>
          ))}
        </div>
      </div>
    </section>
  )
}
