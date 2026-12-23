import { countNoun } from '../count-noun'
import type { ChapterKey, CourseMove } from '../course/course'
import {
  MAX_BOARDS,
  MAX_FINDINGS,
  RECURRING_GAMES,
  buildFindings,
  chronological,
  countPhrase,
  isSignFlip,
  moveNumber,
  type Finding,
  type GroupFacts,
  type InstanceFacts,
} from '../diagnosis/finding'
import { suddenBlunderFinding, withSuddenFinding } from '../diagnosis/out-of-nowhere'
import type { Verdict } from '../diagnosis/verdict'
import { isMateStanding, standing, standingClause } from '../training/reveal'
import { boardSplit, type BoardHabitGroup } from './board-split'
import type { ReportFinding } from './report-finding'

export const HABIT_TAG_PREFIX = 'sudden:'

export const HABIT_RULE: Record<ChapterKey, string> = {
  moved:
    "Counted when your sudden blunder lost a lot by the engine's evals and left the piece it moved where taking it wins them material. " +
    'Worked out from the captures on that square and what taking there would leave open elsewhere, and counted only when they took it and the engine agrees they were right to. One board per game: its first sudden blunder.',
  lastmove:
    "Counted when your sudden blunder lost a lot by the engine's evals, their move just before it had put a piece of yours where taking it wins them material, and it could still be taken after your move. " +
    'Worked out from the captures on that square and what taking there would leave open elsewhere, and counted only when they took it and the engine agrees they were right to. One board per game: its first sudden blunder.',
  mate:
    "Counted when your sudden blunder lost a lot by the engine's evals and left them a mate in one, or a check after which every reply allows mate in one. " +
    'Found by trying their moves on the board, not by an engine search. One board per game: its first sudden blunder.',
}

const lowerFirst = (s: string) => s.charAt(0).toLowerCase() + s.slice(1)

export function habitFinding(habit: BoardHabitGroup, gameCount: number, chapterLinks: boolean): ReportFinding {
  const ordered = chronological([...habit.instances])
  const n = ordered.length
  const batch = countNoun(gameCount, 'game')
  const door = `In ${n} of your ${batch}`
  const drawable = ordered.filter((i) => i.from !== null && i.to !== null)
  const shown = drawable.slice(0, MAX_BOARDS)
  return {
    tag: `${HABIT_TAG_PREFIX}${habit.key}`,
    label: habit.chapter.title,
    checked: null,
    frequency: n,
    gameCount,
    recurring: true,
    status: `${n} of ${batch}`,
    note: null,
    claim: [{ text: `${door}, ${lowerFirst(habit.chapter.short)}`, door }],
    rule: HABIT_RULE[habit.key],
    boards: shown.map((i) => ({
      key: `${i.gameId}:${i.rootPly}`,
      label: `Move ${moveNumber(i.rootPly)}: ${i.rootSan}`,
      fen: i.fenBefore,
      orientation: i.userColor,
      from: i.from!,
      to: i.to!,
    })),
    shownNote: drawable.length > shown.length ? `${shown.length} of ${drawable.length} shown` : null,
    sources: ordered.map((i) => ({
      key: `${i.gameId}:${i.rootPly}`,
      gameId: i.gameId,
      rootPly: i.rootPly,
      playedAt: i.playedAt,
      opponent: i.opponent,
      moveNumber: moveNumber(i.rootPly),
      result: i.result,
      counted: true,
    })),
    ...(chapterLinks ? { link: { href: `/course/${habit.chapter.slug}`, text: 'Practice it in its chapter' } } : {}),
  }
}

export function observationalHeading(checked: string | null): string | null {
  if (!checked) return checked
  const m = /^(Each board shows .+?) that led to (?:a later blunder|a blunder|a second one)\.$/.exec(checked)
  if (!m) return checked
  const second = checked.endsWith('a second one.')
  return `${m[1]}, with ${second ? 'a second one later' : 'a later blunder'} in the same game.`
}

export function reportChainFindings(
  groups: GroupFacts[],
  instancesByTag: Map<string, InstanceFacts[]>,
  gameCount: number,
  suddenFirst: boolean,
): Finding[] {
  const findings = buildFindings(groups, instancesByTag, gameCount)
  if (!suddenFirst) return findings

  return findings.flatMap((finding) => {
    const instances = instancesByTag.get(finding.tag) ?? []
    const games = new Set(instances.map((i) => i.gameId)).size
    if (games === 0) return []
    const recurring = finding.recurring && games >= RECURRING_GAMES
    const base = `${games} of ${countNoun(gameCount, 'game')}`
    const backed = { frequency: games, recurring, status: recurring ? base : `${base}, not yet a habit` }
    const opening = finding.tag === 'opening_preparation_gap'
    const title = opening ? { label: 'Early moves before a blunder', checked: null } : { checked: observationalHeading(finding.checked) }
    const counted = instances.filter(isSignFlip)
    if (counted.length === 0) {
      return [{
        ...finding,
        ...backed,
        ...title,
        claim: [{ text: `This came up in ${games} of your ${countNoun(gameCount, 'game')}.`, door: true }],
        rule: 'The stored analysis pairs each listed move with a later blunder.',
      }]
    }

    const door = countPhrase(counted.length, instances.length)
    const bands = new Set(counted.map((instance) => standing(instance.afterCp!)))
    const after = bands.size === 1 ? Array.from(bands)[0]! : 'behind'
    return [{
      ...finding,
      ...backed,
      ...title,
      claim: [
        {
          text: isMateStanding(after)
            ? `${door}, the engine had you ahead before this move; after the later blunder, ${standingClause(after, 'past')}.`
            : `${door}, the engine had you ahead before this move and ${after} after the later blunder.`,
          door,
        },
        ...finding.claim.slice(1),
      ],
      rule: 'Counted when the engine had you ahead before this move and behind after the later blunder.',
    }]
  })
}

export const HABIT_CHAPTER_LINKS = true

export interface ReportV2Input {
  moves: readonly CourseMove[] | null
  chapterLinks: boolean
}

export function reportFindings(input: {
  verdict: Verdict | null
  findings: readonly Finding[]
  sudden: readonly InstanceFacts[]
  gameCount: number
  v2: ReportV2Input | null
}): ReportFinding[] {
  const lead = suddenBlunderFinding(input.sudden, input.gameCount)
  const suddenLeads = !!input.verdict?.suddenLeads
  if (!input.v2 || !suddenLeads || !lead) return withSuddenFinding(input.findings, lead, suddenLeads)
  const { habits } = boardSplit(input.sudden, input.v2.moves)
  const named = habits.map((h) => habitFinding(h, input.gameCount, HABIT_CHAPTER_LINKS && input.v2!.chapterLinks))
  return [withCoverage(lead), ...named.map(withCoverage), ...input.findings].slice(0, MAX_FINDINGS)
}

function withCoverage<F extends Finding>(f: F): F {
  const games = f.sources.length
  return { ...f, shownNote: f.boards.length < games ? `${f.boards.length} of ${games} shown` : null }
}
