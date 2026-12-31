'use client'

import { useRef, useState, type CSSProperties, type ReactNode } from 'react'
import Link from 'next/link'
import { ArrowUpRight } from 'lucide-react'
import { cropOf, within } from '@/lib/course/crop'
import { chapterDoor, pathDoor } from '@/lib/course/place'
import { CHAPTER_STEPS } from '@/lib/course/steps-names'
import type { PathBoard } from '@/lib/course/path-boards'
import type { PathChapter, PathCurrent, PathProps } from '@/lib/course/props'
import type { FinishPlace } from '@/lib/course/finish'
import { prefersReducedMotion, scrollBehavior } from '@/lib/motion'
import Crop from './Crop'
import { useDay } from './Finish'
import GamesDialog from './GamesDialog'
import { EXAMPLES } from './path-examples'
import PathStage, { type Flight } from './PathStage'
import { plural, shortDate } from './shared'
import { usePlaces } from './usePlaces'
import './course.css'
import './path.css'
import './front.css'

const DONE = CHAPTER_STEPS.length - 1
const TOP_BAR = 56
const placed = (path: PathProps, slug: string, local: number): number => {
  const p = path.places?.[slug]
  return !p ? local : p.phase === 'practice' ? Math.min(local, DONE - 1) : DONE
}

function Stands({ place }: { place: FinishPlace }) {
  const day = useDay(place.phase === 'waiting' ? place.on : null)
  return <>{place.phase === 'learned' ? 'Learned' : place.phase === 'check' ? 'Ready to prove' : `Prove it opens on ${day}`}</>
}

export function lets(b: PathBoard, key: PathChapter['key']): string {
  const t = b.threat
  if (!t) return 'was your move.'
  if (t.takes === 'mate') return t.san.endsWith('#') ? `lets them mate with ${t.san}.` : `lets them force mate with ${t.san}.`
  return key === 'lastmove' ? `doesn’t save your ${t.takes}.` : `lets them take your ${t.takes}.`
}

export function told(b: PathBoard): string {
  const [on, off] = b.result === 'loss' ? ['Lost to', 'Lost'] : b.result === 'win' ? ['Beat', 'Won'] : b.result === 'draw' ? ['Drew with', 'Drew'] : ['Played', 'Played']
  return b.opponent ? `${on} ${b.opponent}` : off
}

export function opensOn(replay: readonly PathBoard[]): number {
  return Math.max(0, replay.findIndex(b => b.threat && within(cropOf(b), b.threat.from, b.color)))
}

export default function CoursePath({ path, base = '/course' }: { path: PathProps; base?: string }) {
  const local = usePlaces()
  const at = (slug: string) => placed(path, slug, local[slug] ?? 0)
  const views = [path.current, ...path.others].filter((c): c is PathCurrent => c !== null)
  const ready = path.chapters.find(c => path.places?.[c.slug]?.phase === 'check')
  const left = path.chapters.find(c => c.open && at(c.slug) < DONE)
  const lead = ready ?? left ?? path.current ?? path.chapters[0]

  const [picked, setPicked] = useState<{ slug: string; k: number | null; press: number } | null>(null)
  const [all, setAll] = useState(false)
  const flight = useRef<Flight | null>(null)
  const head = useRef<HTMLDivElement>(null)
  const stage = useRef<HTMLDivElement>(null)
  const pictures = useRef<HTMLOListElement>(null)

  const chapter = path.chapters.find(c => c.slug === picked?.slug) ?? lead
  const view = views.find(v => v.slug === chapter.slug)
  const press = picked?.press ?? 0
  const face = (c: PathChapter): PathBoard => {
    const replay = views.find(v => v.slug === c.slug)?.replay ?? []
    return replay[opensOn(replay)] ?? EXAMPLES[c.slug]
  }
  const board = (picked && picked.k !== null && view?.replay[picked.k]) || face(chapter)
  const example = !view?.replay.length

  const show = (slug: string, k: number | null, picture: HTMLElement, pointed: boolean) => {
    const box = stage.current?.querySelector<HTMLElement>('.cp-stage')
    const r = box?.getBoundingClientRect()
    const to = path.chapters.find(c => c.slug === slug)!
    const next = (k !== null && views.find(v => v.slug === slug)?.replay[k]) || face(to)
    const still = !stage.current?.querySelector('.cp-fliers > *')
    if (box && r && r.bottom > 0 && r.top < window.innerHeight && pointed && still && next !== board && !prefersReducedMotion()) {
      const home = slug !== chapter.slug && board === face(chapter) ? pictures.current?.children[chapter.n - 1]?.querySelector('.cp-crop')?.getBoundingClientRect() : undefined
      const crop = picture.querySelector('.cp-crop')!
      const shown = crop.firstElementChild!.cloneNode(true) as HTMLElement
      if (picture.matches(':hover:not([aria-pressed="true"])') && window.matchMedia('(hover: hover)').matches) shown.classList.add('was-played')
      flight.current = { from: crop.getBoundingClientRect(), face: shown, old: box.cloneNode(true) as HTMLElement, home: home && { to: home, crop: cropOf(board) } }
    }
    if (head.current && head.current.getBoundingClientRect().top < TOP_BAR) head.current.scrollIntoView({ block: 'start', behavior: scrollBehavior() })
    setPicked({ slug, k, press: press + 1 })
  }

  return (
    <div className="course-root cp-root" data-testid="course-path">
      <div className="cp-main">
        <div className="cp-head" ref={head}>
          <div key={path.current ? chapter.slug : 'none'} className={press ? 'cp-new' : undefined}>
            <Words path={path} chapter={chapter} view={view} onGames={() => setAll(true)} />
          </div>
        </div>
        <div className="cp-board" ref={stage}>
          <PathStage board={board} press={press} theirs={chapter.key === 'lastmove'} example={example} flight={flight} />
          <p key={press} className={`cp-says${press ? ' cp-new' : ''}`}>
            <span>
              {example && <span className="cp-example">Example</span>}
              <b>
                {board.moveNumber}
                {board.san}
              </b>{' '}
              {lets(board, chapter.key)}
              {board.threat && <span className="course-sr"> {board.threat.sentence}</span>}
            </span>
            {!example && (
              <a className="cp-open" href={`/games/${board.gameId}/review`} title={board.opponent ? told(board) : undefined}>
                <span className="course-sr">Open the game: </span>
                <span className="cp-who">{told(board)},</span>
                <span className="cp-when">{shortDate(board.playedAt)}</span>
                <ArrowUpRight size={15} strokeWidth={1.75} aria-hidden="true" />
              </a>
            )}
          </p>
          <p className="course-sr" role="status">
            {press > 0 && (picked?.k == null ? chapter.habit : `${board.moveNumber}${board.san} ${lets(board, chapter.key)}`)}
          </p>
        </div>
        <div className="cp-body">
          <Doors path={path} chapter={chapter} view={view} at={at(chapter.slug)} base={base} left={Boolean(left)} />
          {view && <Track key={`${chapter.slug}:${at(chapter.slug)}`} view={view} at={at(chapter.slug)} done={done(at(chapter.slug), path.places?.[chapter.slug])} base={base} />}
        </div>
        <nav className="cp-chapters" aria-label="Chapters">
          <ol ref={pictures}>
            {path.chapters.map(c => {
              const place = path.places?.[c.slug]
              const says = path.current ? side(c, at(c.slug)) : null
              return (
                <li key={c.slug}>
                  <button
                    type="button"
                    className={`cp-press cp-chapter${c.open ? '' : ' is-closed'}`}
                    aria-pressed={c.slug === chapter.slug}
                    onClick={e => show(c.slug, null, e.currentTarget, e.detail > 0)}
                  >
                    <Crop board={face(c)} />
                    {c.open && <Bar done={done(at(c.slug), place)} />}
                    <span className="cp-name">
                      <span className="course-sr">Chapter </span>
                      <span className="cp-n">{c.n}</span>
                      <span className="course-sr">:</span> {c.title}
                    </span>
                    <span className="cp-side">{c.slug === chapter.slug && (says || place?.phase === 'check') ? null : (says ?? (at(c.slug) < DONE ? null : place ? <Stands place={place} /> : 'Practice done'))}</span>
                  </button>
                </li>
              )
            })}
          </ol>
          <span className="cp-ring" aria-hidden="true" style={{ ['--at' as string]: chapter.n - 1 } as CSSProperties} />
        </nav>
      </div>
      {view && (
        <GamesDialog
          chapter={view}
          open={all}
          onClose={() => setAll(false)}
          onShow={(k, picture, pointed) => {
            setAll(false)
            show(chapter.slug, k, picture, pointed)
          }}
        />
      )}
    </div>
  )
}

const done = (at: number, place?: FinishPlace) => (place?.phase === 'learned' ? CHAPTER_STEPS.length : at)

const Bar = ({ done }: { done: number }) => (
  <span className="cp-bar" aria-hidden="true">
    {CHAPTER_STEPS.map((s, i) => (
      <i key={s.key} className={i < done ? 'is-on' : undefined} />
    ))}
  </span>
)

const side = (c: PathChapter, at: number): string | null => (!c.open ? 'Not in your games yet' : at > 0 && at < DONE ? `Next: ${CHAPTER_STEPS[at].label}` : null)

function Words({ path, chapter, view, onGames }: { path: PathProps; chapter: PathChapter; view?: PathCurrent; onGames: () => void }) {
  const { games } = path
  const title = (says: string) => <h1>{says}</h1>
  if (!path.current) {
    return (
      <>
        {title(games === 0 ? 'Your course starts with your games.' : 'No habit stands out yet.')}
        <p className="cp-lead">A chapter opens when its mistake turns up four times, across three games you lost.</p>
      </>
    )
  }
  if (!view) {
    return (
      <>
        {title(chapter.habit)}
        <p className="cp-lead">Not a habit in your games yet. It opens at four times, across three games you lost.</p>
      </>
    )
  }
  return (
    <>
      {title(chapter.habit)}
      <p className="cp-lead">
        In{' '}
        <button type="button" className="cp-count" aria-haspopup="dialog" onClick={onGames}>
          {view.games} of your {plural(games, 'game')}
        </button>
        .{view.lossGames > 0 && ` You lost ${view.lossGames === view.games ? 'all of them' : view.lossGames}.`}
      </p>
    </>
  )
}

function Doors({ path, chapter, view, at, base, left }: { path: PathProps; chapter: PathChapter; view?: PathCurrent; at: number; base: string;  left: boolean }) {
  const place = path.places?.[chapter.slug]
  const main = (href: string, label: ReactNode) => (
    <Link className="course-btn course-btn-primary cp-start" href={href}>
      {label}
    </Link>
  )
  const quiet = (href: string, label: ReactNode) => (
    <Link className="course-btn cp-start" href={href}>
      {label}
    </Link>
  )
  const doors = () => {
    if (!view) return main('/games', path.games === 0 ? 'Analyze some games' : 'Analyze more games')
    if (place?.phase === 'check') {
      const door = chapterDoor(chapter, DONE, base, true)
      return main(door.href, door.label)
    }
    const door = pathDoor(view, at)
    if (at < DONE) return main(`${base}/${door.href}`, door.label)
    return (
      <>
        {!left && main('/games', 'Analyze new games')}
        {quiet(`${base}/${door.href}`, place ? `Open chapter ${chapter.n}` : door.label)}
      </>
    )
  }
  return <div className="cp-doors">{doors()}</div>
}

function Track({ view, at, done, base }: { view: PathCurrent; at: number; done: number; base: string }) {
  return (
    <ol className="cp-track" aria-label="Chapter steps">
      {CHAPTER_STEPS.map((s, i) => (
        <li key={s.key} aria-current={i === at && done <= i ? 'step' : undefined} style={{ ['--p' as string]: i < done ? 1 : 0, ['--i' as string]: i } as CSSProperties}>
          <Link href={`${base}/${i === 1 ? view.start : `${view.slug}?step=${s.key}`}`} prefetch={false}>
            {s.label}
          </Link>
        </li>
      ))}
    </ol>
  )
}
