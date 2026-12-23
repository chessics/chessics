'use client'

import { useRef, useState, useSyncExternalStore } from 'react'
import Link from 'next/link'
import { pathDoor, rawPlaces, readPlaces } from '@/lib/course/place'
import { CHAPTER_STEPS } from '@/lib/course/steps-names'
import type { PathChapter, PathCurrent, PathProps } from '@/lib/course/props'
import type { FinishPlace } from '@/lib/course/finish'
import { scrollBehavior } from '@/lib/motion'
import { GameRows, GameStage, how } from './GameBoards'
import { useDay } from './Finish'
import { EXAMPLES } from './path-examples'
import { Plays, plural } from './shared'
import './course.css'
import './path.css'

const listen = (changed: () => void) => {
  window.addEventListener('storage', changed)
  return () => window.removeEventListener('storage', changed)
}
const usePlaces = () => readPlaces(useSyncExternalStore(listen, () => rawPlaces(), () => null))

const DONE = CHAPTER_STEPS.length - 1

const placed = (path: PathProps, slug: string, local: number): number => {
  const p = path.places?.[slug]
  return !p ? local : p.phase === 'practice' ? Math.min(local, DONE - 1) : DONE
}

function Stands({ place }: { place: FinishPlace }) {
  const day = useDay(place.phase === 'waiting' ? place.on : null)
  return <>{place.phase === 'learned' ? 'Learned' : place.phase === 'check' ? 'Ready to prove' : `Prove it opens on ${day}`}</>
}

export default function CoursePath({ path, base = '/course' }: { path: PathProps; base?: string }) {
  const { current } = path
  const local = usePlaces()
  const places = Object.fromEntries(path.chapters.map(c => [c.slug, placed(path, c.slug, local[c.slug] ?? 0)]))
  if (!current) return <NothingYet path={path} />
  const others = path.chapters.filter(c => c.n !== current.n)
  const ready = path.chapters.find(c => path.places?.[c.slug]?.phase === 'check') ?? null
  const next = others.find(c => c.open && (places[c.slug] ?? 0) < DONE) ?? null
  return (
    <div className="course-root path-root" data-testid="course-path">
      <Now current={current} games={path.games} base={base} at={places[current.slug] ?? 0} next={next} nextAt={next ? places[next.slug] ?? 0 : 0} place={path.places?.[current.slug]} ready={ready} />
      {others.length > 0 && (
        <section className="path-others" aria-labelledby="path-others-title">
          <h2 id="path-others-title">Also on your path</h2>
          <ol>
            {others.map(c => (
              <Other key={c.slug} chapter={c} base={base} at={places[c.slug] ?? 0} place={path.places?.[c.slug]} />
            ))}
          </ol>
        </section>
      )}
    </div>
  )
}

const Mini = ({ at }: { at: number }) => (
  <span className="path-mini" aria-hidden="true">
    {CHAPTER_STEPS.map((s, i) => (
      <i key={s.key} className={i <= at ? 'is-on' : undefined} />
    ))}
  </span>
)

function Other({ chapter: c, base, at, place }: { chapter: PathChapter; base: string; at: number; place?: FinishPlace }) {
  const words = (
    <>
      <span className="path-n" aria-hidden="true">
        {c.n}
      </span>
      <span className="path-habit">
        <span className="course-sr">Chapter {c.n}: </span>
        {c.habit}
      </span>
    </>
  )
  return (
    <li>
      {c.open ? (
        <Link className="path-other" href={`${base}/${c.slug}${at ? `?step=${CHAPTER_STEPS[at].key}` : ''}`} prefetch={false}>
          {words}
          <span className="path-side">
            {at > 0 && <Mini at={at} />}
            {at >= DONE && place ? <Stands place={place} /> : at >= DONE ? 'Practice done' : at ? `Next: ${CHAPTER_STEPS[at].label}` : plural(c.games, 'game')}
          </span>
        </Link>
      ) : (
        <div className="path-other is-closed">
          {words}
          <span className="path-side">Not a habit in your games yet</span>
        </div>
      )}
    </li>
  )
}

function NothingYet({ path: { games, chapters } }: { path: PathProps }) {
  const [k, setK] = useState(0)
  const [plays, setPlays] = useState(0)
  const board = useRef<HTMLDivElement>(null)
  const b = EXAMPLES[chapters[k].slug]
  const show = (i: number) => {
    setK(i)
    setPlays(n => n + 1)
    board.current?.scrollIntoView({ block: 'nearest', behavior: scrollBehavior() })
  }
  return (
    <div className="course-root path-root" data-testid="course-path">
      <section className="path-now is-empty" aria-labelledby="path-title">
        <div className="path-head">
          <h1 id="path-title">{games === 0 ? 'Your course starts with your games.' : 'No habit stands out yet.'}</h1>
          <p className="path-lead">
            {games === 0
              ? "Every chapter is played on positions from games you've already played."
              : games === 1
                ? 'Your one analysed game is too few to show a mistake that keeps coming back.'
                : `In your ${games} analysed games, no mistake came back often enough to open a chapter.`}
          </p>
          <Link className="course-btn course-btn-primary path-start" href="/games">
            {games === 0 ? 'Analyze some games' : 'Analyze more games'}
          </Link>
        </div>
        <div className="path-board" ref={board}>
          <GameStage board={b} plays={plays} example />
          <p className="path-says" role="status">
            <span className="path-example">Example</span>{' '}
            <b>
              {b.moveNumber}
              {b.san}
            </b>{' '}
            {b.threat?.sentence}
          </p>
        </div>
        <div className="path-body">
          <h2 id="path-opens">A chapter opens when one of these turns up four times, across at least three games you lost.</h2>
          <ol className="path-shows" aria-labelledby="path-opens">
            {chapters.map((c, i) => (
              <li key={c.slug}>
                <button type="button" aria-pressed={i === k} onClick={() => show(i)}>
                  <Plays />
                  <span className="path-habit">{c.habit}</span>
                </button>
              </li>
            ))}
          </ol>
        </div>
      </section>
    </div>
  )
}

function mainDoor(current: PathCurrent, at: number, base: string, next: PathChapter | null, nextAt: number): { label: string; href: string } {
  if (at < DONE) {
    const door = pathDoor(current, at)
    return { label: door.label, href: `${base}/${door.href}` }
  }
  if (!next) return { label: 'Analyze new games', href: '/games' }
  return { label: `${nextAt ? 'Continue' : 'Start'} chapter ${next.n}`, href: `${base}/${next.slug}${nextAt ? `?step=${CHAPTER_STEPS[nextAt].key}` : ''}` }
}

function Now({ current, games, base, at, next, nextAt, place, ready }: { current: PathCurrent; games: number; base: string; at: number; next: PathChapter | null; nextAt: number; place?: FinishPlace;  ready: PathChapter | null }) {
  const door = ready ? { label: `Prove chapter ${ready.n}`, href: `${base}/${ready.slug}?step=prove` } : mainDoor(current, at, base, next, nextAt)
  const again = pathDoor(current, at)
  const [k, setK] = useState(0)
  const [plays, setPlays] = useState(0)
  const [all, setAll] = useState(false)
  const b = current.replay[k]
  const linked = current.door.filter(d => d.link && d.gameId && !current.replay.some(r => r.gameId === d.gameId)).reverse()
  const kept = current.door.filter(d => !d.link).length
  const others = linked.length + kept
  const board = useRef<HTMLDivElement>(null)
  const show = (i: number) => {
    setK(i)
    setPlays(n => n + 1)
    board.current?.scrollIntoView({ block: 'nearest', behavior: scrollBehavior() })
  }
  return (
    <section className={`path-now${b ? '' : ' is-wordy'}`} aria-labelledby="path-title">
      <div className="path-head">
        <h1 id="path-title">{current.habit}</h1>
      </div>
      {b && (
        <div className="path-board" ref={board}>
          <GameStage board={b} plays={plays} />
          <p className="path-says">
            <span role="status">
              <b>
                {b.moveNumber}
                {b.san}
              </b>{' '}
              {b.threat?.sentence}
            </span>{' '}
            <a className="path-open" href={`/games/${b.gameId}/review`}>
              Open the game
            </a>
          </p>
        </div>
      )}
      <div className="path-body">
        <div className="path-doors">
          <Link className="course-btn course-btn-primary path-start" href={door.href}>
            {door.label}
          </Link>
          {at >= DONE && !place && (
            <Link className="course-btn path-start" href={`${base}/${again.href}`}>
              {again.label}
            </Link>
          )}
        </div>
        {at >= DONE && place?.phase !== 'check' && (
          <p className="path-next">
            {next ? (
              <>
                {place ? <Stands place={place} /> : 'Practice is done here'}.{' '}
                <span>
                  Next: <b>{next.habit}</b>
                </span>
              </>
            ) : place ? (
              <>
                <Stands place={place} />.
              </>
            ) : (
              'Practice is done in every open chapter. Take it into your next games.'
            )}
          </p>
        )}
        <ol key={at} className={`path-track${at >= DONE ? ' is-finished' : ''}`} aria-label="Chapter steps">
          {CHAPTER_STEPS.map((s, i) => (
            <li key={s.key} aria-current={i === at ? 'step' : undefined} className={i < at ? 'is-done' : undefined} style={{ ['--p' as string]: i <= at ? 1 : 0, ['--i' as string]: i }}>
              <Link href={`${base}/${i === 1 ? current.start : `${current.slug}?step=${s.key}`}`} prefetch={false}>
                {s.label}
              </Link>
            </li>
          ))}
        </ol>
        <p className="path-lead">
          It happened in {current.games} of your {plural(games, 'analysed game')}
          {current.lossGames > 0 && `, and you lost ${current.lossGames === current.games ? 'all' : current.lossGames} of them`}.
        </p>
        {b && <GameRows boards={current.replay} at={k} onShow={show} />}
        {others > 0 && (
          <button type="button" className="path-all" aria-expanded={all} aria-controls="path-all-games" onClick={() => setAll(a => !a)}>
            {all ? 'Show fewer games' : b ? `Show the other ${plural(others, 'game')}` : `Show all ${plural(others, 'game')}`}
          </button>
        )}
        <div id="path-all-games" hidden={!all}>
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
          {kept > 0 && <p className="path-kept">{kept === 1 ? 'One more holds a position' : `${kept} more hold positions`} you&apos;ll play in the course.</p>}
        </div>
      </div>
    </section>
  )
}
