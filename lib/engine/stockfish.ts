import { join } from 'node:path'
import { Worker } from 'node:worker_threads'

export const STOCKFISH_FILE = join(process.cwd(), 'vendor', 'stockfish', 'stockfish-19-lite-single.js')

export interface Search {
  depth: number
  movetimeMs: number
  timeoutMs: number
}

export interface Found {
  depth: number
  centipawns: number | null
  mate: number | null
  continuationArr: string[]
}

const BOOT = `
const { parentPort, workerData } = require('node:worker_threads')
const engine = require(workerData)()
engine.listener = line => parentPort.postMessage(String(line))
parentPort.on('message', command => engine.processCommand(command))
`

const HASH_MB = 16

export function lastExact(lines: readonly string[], whiteToMove: boolean): Found | null {
  for (let i = lines.length - 1; i >= 0; i--) {
    const m = lines[i].match(/^info depth (\d+) .*\bscore (cp|mate) (-?\d+) (?!lowerbound|upperbound).*?\bpv (.+)$/)
    if (!m) continue
    const score = Number(m[3]) * (whiteToMove ? 1 : -1)
    return { depth: Number(m[1]), centipawns: m[2] === 'cp' ? score : null, mate: m[2] === 'mate' ? score : null, continuationArr: m[4].trim().split(/\s+/) }
  }
  return null
}

export function createStockfish(file: string = STOCKFISH_FILE) {
  let worker: Worker | null = null
  let last: Promise<unknown> = Promise.resolve()

  const stop = () => {
    const w = worker
    worker = null
    void w?.terminate()
  }

  const start = () => {
    const w = new Worker(BOOT, { eval: true, workerData: file })
    w.unref()
    w.postMessage(`setoption name Hash value ${HASH_MB}`)
    const gone = () => { if (worker === w) worker = null }
    w.on('error', gone)
    w.on('exit', gone)
    return w
  }

  const run = (fen: string, { depth, movetimeMs }: Search, until: number) =>
    new Promise<Found | null>(resolve => {
      const left = until - Date.now()
      if (left <= 0) return resolve(null)
      const w = (worker ??= start())
      const lines: string[] = []
      const done = (found: Found | null) => {
        clearTimeout(timer)
        w.off('message', hear)
        w.off('error', lost)
        w.off('exit', lost)
        resolve(found)
      }
      const lost = () => done(null)
      const hear = (line: string) => {
        if (line.startsWith('info depth')) lines.push(line)
        else if (line.startsWith('bestmove')) done(lastExact(lines, fen.split(' ')[1] !== 'b'))
      }
      const timer = setTimeout(() => { stop(); done(null) }, left)
      w.on('message', hear)
      w.on('error', lost)
      w.on('exit', lost)
      w.postMessage('ucinewgame')
      w.postMessage(`position fen ${fen}`)
      w.postMessage(`go depth ${depth} movetime ${Math.max(1, Math.min(movetimeMs, left))}`)
    })

  return {
    search(fen: string, how: Search): Promise<Found | null> {
      if (!/^[1-8pnbrqkPNBRQK/]+ [wb] [-\w]+ [-a-h1-8]+( \d+ \d+)?$/.test(fen)) return Promise.resolve(null)
      const until = Date.now() + how.timeoutMs
      const answer = last.then(() => run(fen, how, until)).catch(() => null)
      last = answer
      return answer
    },
    stop,
  }
}

export type Stockfish = ReturnType<typeof createStockfish>

export function stockfish(): Stockfish {
  const kept = globalThis as typeof globalThis & { __stockfish?: Stockfish }
  return (kept.__stockfish ??= createStockfish())
}
