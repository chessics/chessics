import { lastExact, type Found } from './uci'

export const ENGINE_URL = '/engine/stockfish-19-lite-single.js'

export interface BrowserSearch { depth: number; movetimeMs: number }

export interface BrowserEngine {
  search(fen: string, how: BrowserSearch): Promise<Found | null>
  lanes: number
  stop(): void
}

const START_MS = 45_000

export function lanesFor(cores: number | undefined): number {
  return Math.max(1, Math.min(3, Math.floor((cores ?? 2) / 2)))
}

function startOne(url: string) {
  const worker = new Worker(url)
  let hear: ((line: string) => void) | null = null
  let gone: Error | null = null
  let fail: ((e: Error) => void) | null = null
  const lose = (why: string) => { gone = new Error(why); fail?.(gone) }
  worker.onmessage = e => { if (typeof e.data === 'string') hear?.(e.data) }
  worker.onerror = () => lose('engine_failed')

  const until = <T,>(send: string[], listen: (line: string, done: (value: T) => void) => void, limit: number) =>
    new Promise<T>((resolve, reject) => {
      if (gone) return reject(gone)
      const settle = () => { hear = null; fail = null; clearTimeout(timer) }
      const timer = setTimeout(() => { settle(); lose('engine_silent'); reject(gone) }, limit)
      fail = e => { settle(); reject(e) }
      hear = line => listen(line, value => { settle(); resolve(value) })
      send.forEach(command => worker.postMessage(command))
    })

  return {
    ready: () => until<void>(['setoption name Hash value 16', 'isready'], (line, done) => { if (line === 'readyok') done() }, START_MS),
    search(fen: string, { depth, movetimeMs }: BrowserSearch) {
      const lines: string[] = []
      return until<Found | null>(['ucinewgame', `position fen ${fen}`, `go depth ${depth} movetime ${movetimeMs}`], (line, done) => {
        if (line.startsWith('info depth')) lines.push(line)
        else if (line.startsWith('bestmove')) done(lastExact(lines, fen.split(' ')[1] !== 'b'))
      }, movetimeMs + 20_000)
    },
    stop: () => { worker.terminate(); lose('engine_stopped') },
  }
}

export async function startBrowserEngine(url: string = ENGINE_URL, lanes: number = lanesFor(navigator.hardwareConcurrency)): Promise<BrowserEngine> {
  if (typeof Worker === 'undefined' || typeof WebAssembly === 'undefined') throw new Error('engine_unsupported')
  const first = startOne(url)
  try { await first.ready() } catch (e) { first.stop(); throw e }
  const all = [first]
  const idle = [first]
  const waiting: Array<(one: typeof first) => void> = []
  const free = (one: typeof first) => { const next = waiting.shift(); if (next) next(one); else idle.push(one) }
  let stopped = false
  for (let i = 1; i < lanes; i++) {
    const more = startOne(url)
    more.ready().then(() => { if (stopped) more.stop(); else { all.push(more); free(more) } }, () => more.stop())
  }
  return {
    lanes,
    async search(fen, how) {
      const one = idle.pop() ?? await new Promise<typeof first>(resolve => waiting.push(resolve))
      try { return await one.search(fen, how) } finally { free(one) }
    },
    stop() { stopped = true; all.forEach(one => one.stop()) },
  }
}
