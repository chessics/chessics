import { ahead, FEWEST, FIRST, OPENING_GAMES, RUN, share, SPEEDS, total, TRIED, WEEK, type Counts, type Day, type Found, type Group, type Three } from './count'
import { SITE_NAMES, type Problem, type Site } from './read'

export type Who = 'you' | 'player'
const n = (x: number) => x.toLocaleString('en-US')
const pct = (won: number, games: number) => Math.round((100 * won) / games)

export function hourName(h: number): string {
  const at = ((h % 24) + 24) % 24
  return at === 0 ? 'midnight' : at === 12 ? 'noon' : `${at % 12}\u00a0${at < 12 ? 'AM' : 'PM'}`
}
export const hoursFrom = (h: number, run = RUN) => `${hourName(h)} and ${hourName(h + run)}`

export interface Answer {
  kind: 'best' | 'worst' | 'maybe' | 'same' | 'few' | 'narrow'
  title: string
  line: string
  from: number | null
  sure: boolean
  shares: [number, number] | null
}

const SAME = 3
const shares = (g: Group): [number, number] => [pct(g.won, g.games), Math.round(100 * g.rest)]
const byLuck = (luck: number) => `Luck alone would do this to fewer than 1 player in ${luck * TRIED < .01 ? 100 : 20}.`

export function long(ms: number): string {
  const minutes = Math.round(ms / 60_000), halves = Math.round(minutes / 30)
  const hours = halves < 20 && halves % 2 ? `${(halves - 1) / 2}½` : n(halves < 20 ? halves / 2 : Math.round(minutes / 60))
  return minutes < 120 ? `${n(minutes)} ${minutes === 1 ? 'minute' : 'minutes'}` : `${hours} hours`
}

export function answer(hours: readonly Three[], found: Found['hours'], who: Who = 'you'): Answer {
  const games = hours.reduce((a, h) => a + total(h), 0), you = who === 'you', they = `${you ? 'You' : 'This player'} won`
  const g = found.top
  if (g) {
    const from = g.cells[0]!, best = g === found.best
    return { kind: best ? 'best' : 'worst', from, sure: true, shares: shares(g), title: `${they} ${best ? 'most' : 'least'} between ${hoursFrom(from)}`, line: `${byLuck(found.luck)} Expect a smaller gap in ${you ? 'your' : 'their'} next games.` }
  }
  const plain = { from: null, sure: false, shares: null }
  if (games < 2 * FEWEST) return { kind: 'few', ...plain, title: `${n(games)} ${games === 1 ? 'game is' : 'games are'} too few to compare hours`, line: `It takes ${2 * FEWEST} rated games or more to compare your hours.` }
  const top = found.groups[0]
  if (!top) {
    const runs = hours.map((_, h) => Array.from({ length: RUN }, (_, i) => total(hours[(h + i) % 24]!)).reduce((a, b) => a + b, 0)), most = Math.max(...runs)
    return most >= .9 * games
      ? { kind: 'narrow', ...plain, title: `${you ? 'You' : 'This player'} nearly always played between ${hoursFrom(runs.indexOf(most))}`, line: 'So there are no other hours to compare.' }
      : { kind: 'narrow', ...plain, title: 'Too few games at each hour to compare', line: 'It takes more games, on more days.' }
  }
  const from = top.cells[0]!, apart = shares(top)
  if (apart[0] - apart[1] < SAME) return { kind: 'same', ...plain, title: `${they} about as often at any hour`, line: `No three hours are ${SAME} points or more above the rest of the day.` }
  return { kind: 'maybe', from, sure: false, shares: apart, title: `${they}\u00a0most between ${hoursFrom(from)}`, line: 'Any player’s best three hours look good, so this could be luck.' }
}

export const SHARE_OF: [string, string] = ['won in those hours', 'in the rest of the day']

export function afterWords(after: Found['after']): { title: string; shares: [number, number]; of: [string, string]; line: string } {
  return { title: 'You won less right after a loss', shares: [share(after.loss), share(after.win)], of: ['won right after a loss', 'won right after a win'], line: byLuck(after.luck) }
}

export function soFar(hours: readonly Three[]): { from: number; text: string } | null {
  const g = ahead(hours)
  if (!g) return null
  const from = g.cells[0]!
  return { from, text: `Best so far: ${hourName(from)} to ${hourName(from + RUN)}, ${shares(g)[0]}% won` }
}

export function dayWords(day: Day): { short: string; title: string; line: string; result: string } {
  const say = (o: Intl.DateTimeFormatOptions, at: number) => new Intl.DateTimeFormat('en-US', o).format(at).replace(/\s(?=[AP]M$)/, '\u00a0')
  const time = (at: number) => say({ hour: 'numeric', minute: '2-digit' }, at), of = (r: string) => day.games.filter((g) => g.result === r).length
  return {
    short: `${n(day.games.length)} games in one day`,
    title: `You played ${n(day.games.length)} games in one day`,
    line: `${say({ weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }, day.first)}. The first began at ${time(day.first)}, the last at ${time(day.last)}.`,
    result: `${of('won')} won, ${of('drawn')} drawn and ${of('lost')} lost.`,
  }
}

const about = (title: string, name: string) => title.replace(/^You /, `${name} `)

export function card(said: Answer, only: { day: Day } | { after: Found['after'] } | null, { name, site, games, unit, spent = null }: { name: string; site: Site; games: number; unit: number;  spent?: number | null }): { title: string; lines: string[] } {
  const key = `White pawns are wins, black ones losses, ${unit === 1 ? 'one' : `about ${unit}`} to a pawn.`, rated = `${n(games)} rated ${games === 1 ? 'game' : 'games'} on ${SITE_NAMES[site]}`, from = `${rated}.`
  if (only && 'day' in only) { const d = dayWords(only.day); return { title: about(d.title, name), lines: [d.line, `${d.result} ${key}`] } }
  if (only) { const a = afterWords(only.after); return { title: about(a.title, name), lines: [`${a.shares[0]}% won right after a loss, ${a.shares[1]}% right after a win, in ${from}`, `The pawns are games begun after a loss: white won, black lost, ${unit === 1 ? 'one' : `about ${unit}`} to a pawn.`] } }
  return {
    title: said.title.startsWith('You ') ? about(said.title, name) : `When ${name} plays`,
    lines: [...(said.shares ? [`${said.shares[0]}% ${SHARE_OF[0]}, ${said.shares[1]}% ${SHARE_OF[1]}.${said.sure ? '' : ' That could be luck.'}`] : []), `${rated}${spent === null ? '' : `, ${long(spent)} in all`}. ${key}`],
  }
}

export function hourLine(h: number, t: Three): { when: string; what: string } {
  const all = total(t), when = `${hourName(h)} to ${hourName(h + 1)}`
  return { when, what: !all ? 'No games' : all < FEWEST ? 'Too few games to compare' : `${share(t)}% won of ${n(all)} games` }
}

export interface Row {
  key: 'after' | 'colour' | 'speed' | 'rating' | 'ends' | 'days' | 'openings'
  title: string
  what: string
  clear: boolean
  luck: boolean
  bars: { name: string; parts: Three }[]
  short?: string
  parts?: [string, string, string]
}

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']

export function rows(c: Counts, is: Found): Row[] {
  const out: Row[] = []

  const { loss, win, sure, luck } = is.after
  if (total(loss) >= FEWEST && total(win) >= FEWEST) out.push({
    key: 'after', what: 'Right after a loss', clear: sure, luck: luck > FIRST, short: `${share(loss)}% won, ${share(win)}% after a win`,
    title: `You won less right after a loss`,
    bars: [{ name: 'After a loss', parts: loss }, { name: 'After a win', parts: win }],
  })

  if (total(c.white) >= FEWEST && total(c.black) >= FEWEST) {
    const found = is.colour, better = found.best ? 'White' : found.worst ? 'Black' : null
    out.push({
      key: 'colour', what: 'White or Black', clear: !!better, luck: !better,
      title: better ? `You won more with ${better}` : 'White or Black makes no clear difference',
      bars: [{ name: 'White', parts: c.white }, { name: 'Black', parts: c.black }],
    })
  }

  const played = SPEEDS.filter((s) => total(c.speeds[s]) >= FEWEST), pace = is.speeds, fast = pace.top
  if (played.length > 1) out.push({
    key: 'speed', what: 'Time control', clear: !!fast, luck: !fast,
    title: fast ? `You won ${fast === pace.best ? 'most' : 'least'} in ${SPEEDS[fast.cells[0]!]}` : 'No time control is clearly better',
    bars: played.map((s) => ({ name: s[0]!.toUpperCase() + s.slice(1), parts: c.speeds[s] })),
  })

  const how = (e: Counts['wonBy']): Three => [e.mate, e.resign, e.time], lost = how(c.lostBy), won = how(c.wonBy)
  if (total(lost) >= FEWEST && total(won) >= FEWEST) {
    const late = is.late, mine = pct(lost[2], total(lost)), theirs = pct(won[2], total(won))
    out.push({
      key: 'ends', what: 'Running out of time', clear: !!(late.best || late.worst), luck: !(late.best || late.worst) && mine !== theirs,
      title: late.best ? `${mine}% of your losses and ${theirs}% of your wins were on time` : late.worst ? `${theirs}% of your wins and ${mine}% of your losses were on time` : `${theirs}% of wins, ${mine}% of losses`,
      bars: late.best ? [{ name: 'Games lost', parts: lost }, { name: 'Games won', parts: won }] : [{ name: 'Games won', parts: won }, { name: 'Games lost', parts: lost }], parts: ['Checkmate', 'Resigned', 'Out of time'],
    })
  }

  const days = is.days, day = days.top
  if (days.groups.length) out.push({
    key: 'days', what: 'Day of the week', clear: !!day, luck: !day,
    title: day ? `${DAYS[WEEK[day.cells[0]!]!]} was your ${day === days.best ? 'best' : 'worst'} day` : 'No day of the week is clearly better',
    bars: WEEK.filter((d) => total(c.days[d]!)).map((d) => ({ name: DAYS[d]!, parts: c.days[d]! })),
  })

  if (c.openings.length > 1) {
    const found = c.openings.map((o, i) => ({ o, is: is.openings[i]! }))
    const good = found.find((f) => f.is.best), bad = found.find((f) => f.is.worst), named = (good ?? bad)?.o
    out.push({
      key: 'openings', what: 'Openings', clear: !!(good || bad), luck: !(good || bad),
      title: good ? `You won more in the ${good.o.name} as ${good.o.white ? 'White' : 'Black'}` : bad ? `You won less in the ${bad.o.name} as ${bad.o.white ? 'White' : 'Black'}` : 'No opening is clearly better than the others',
      bars: c.openings.filter((o) => !named || o.white === named.white).map((o) => ({ name: named ? o.name : `${o.name}, as ${o.white ? 'White' : 'Black'}`, parts: o.games })),
    })
  }

  const rated = [{ name: 'Rated 50 or more above', parts: c.above }, { name: 'Within 50', parts: c.level }, { name: 'Rated 50 or more below', parts: c.below }].filter((b) => total(b.parts) >= OPENING_GAMES)
  if (rated.length > 1) out.push({ key: 'rating', what: 'Opponent’s rating', clear: false, luck: false, title: '', bars: rated })
  return out
}

export function problemText(problem: Problem, site: Site, name: string): [string, string] {
  const where = SITE_NAMES[site], other = SITE_NAMES[site === 'lichess' ? 'chess.com' : 'lichess']
  switch (problem) {
    case 'bad_name': return ['That is not a username.', 'Use only letters, numbers, “_” and “-”.']
    case 'not_found': return [`${where} has no player called ${name}.`, `Check the spelling, or try ${other}.`]
    case 'withheld': return [`${where} is not sending games right now.`, 'Try again in a few minutes.']
    case 'closed': return [`${name} is a closed account on ${where}.`, `${where} does not give out its games. Try another username.`]
    case 'none': return [`${name} has no rated games on ${where}.`, `Play a few, or try ${other}.`]
    case 'variants': return [`${name} has no rated live games of standard chess.`, 'Unrated, daily and variant games are not counted here.']
    case 'busy': return [`${where} is busy.`, 'Try again in a minute.']
    default: return [`${where} did not answer.`, 'Check your connection and try again.']
  }
}
