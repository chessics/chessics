import { createServer } from 'node:http'
import { spawn } from 'node:child_process'

const PORT = Number(process.argv[2] ?? 8317)
const ENGINE_BIN = process.env.STOCKFISH_BIN ?? 'stockfish'

function engineCount(value) {
  const n = Number(value ?? 1)
  return Number.isInteger(n) ? Math.min(Math.max(n, 1), 4) : 1
}
const ENGINES = engineCount(process.env.STOCKFISH_ENGINES)
const THREADS = Number(process.env.STOCKFISH_THREADS ?? 4)

function hashMb(value) {
  const n = Number(value ?? 256)
  return Number.isInteger(n) ? Math.min(Math.max(n, 128), 1024) : 256
}
const HASH_MB = hashMb(process.env.STOCKFISH_HASH_MB)

function startEngine(n) {
  const proc = spawn(ENGINE_BIN, [], { stdio: ['pipe', 'pipe', 'inherit'] })
  proc.on('exit', (code) => {
    console.error(`[shim] stockfish ${n} exited (${code}) — shutting down`)
    process.exit(1)
  })
  const engine = { proc, buffer: '', lineHandler: null, queue: Promise.resolve(), pending: 0 }
  proc.stdout.on('data', (chunk) => {
    engine.buffer += chunk.toString()
    let idx
    while ((idx = engine.buffer.indexOf('\n')) !== -1) {
      const line = engine.buffer.slice(0, idx).trim()
      engine.buffer = engine.buffer.slice(idx + 1)
      if (engine.lineHandler) engine.lineHandler(line)
    }
  })
  return engine
}

const engines = Array.from({ length: ENGINES }, (_, i) => startEngine(i + 1))

function send(engine, cmd) {
  engine.proc.stdin.write(cmd + '\n')
}

function waitFor(engine, predicate, onLine) {
  return new Promise((resolve) => {
    engine.lineHandler = (line) => {
      if (onLine) onLine(line)
      if (predicate(line)) {
        engine.lineHandler = null
        resolve(line)
      }
    }
  })
}

async function initEngine(engine) {
  send(engine, 'uci')
  let engineId = 'unknown engine'
  await waitFor(
    engine,
    (l) => l === 'uciok',
    (l) => {
      if (l.startsWith('id name ')) engineId = l.slice('id name '.length)
    }
  )
  send(engine, `setoption name Threads value ${THREADS}`)
  send(engine, `setoption name Hash value ${HASH_MB}`)
  send(engine, 'isready')
  await waitFor(engine, (l) => l === 'readyok')
  return engineId
}

async function init() {
  const ids = await Promise.all(engines.map(initEngine))
  console.log(`[shim] stockfish ready: ${ids[0]}, threads ${THREADS}, engines ${ENGINES}`)
}

function pickEngine() {
  return engines.reduce((best, e) => (e.pending < best.pending ? e : best), engines[0])
}

function mateCp(mateWhite, whiteToMove) {
  return mateWhite > 0 ? 10000 : mateWhite < 0 ? -10000 : (whiteToMove ? -10000 : 10000)
}

function lineResult(score, depth, pv, move, whiteToMove) {
  const sign = whiteToMove ? 1 : -1
  if (score?.unit === 'mate') {
    const mateWhite = score.value * sign
    const cp = mateCp(mateWhite, whiteToMove)
    return { centipawns: String(cp), eval: cp / 100, move, type: 'mate', mate: mateWhite, depth, continuationArr: pv }
  }
  const cp = (score?.value ?? 0) * sign
  return { centipawns: String(cp), eval: cp / 100, move, type: 'cp', mate: null, depth, continuationArr: pv }
}

function parseInfoLine(l) {
  const m = l.match(/\bscore (cp|mate) (-?\d+)/)
  if (!m) return null
  const d = l.match(/\bdepth (\d+)/)
  const k = l.match(/\bmultipv (\d+)/)
  const pv = l.match(/\bpv (.+)$/)
  return {
    index: k ? parseInt(k[1], 10) : 1,
    score: { unit: m[1], value: parseInt(m[2], 10) },
    depth: d ? parseInt(d[1], 10) : null,
    pv: pv ? pv[1].trim().split(/\s+/) : [],
  }
}

function evaluate(fen, depth, multiPv = 1) {
  const engine = pickEngine()
  const run = async () => {
    send(engine, 'ucinewgame')
    send(engine, `setoption name MultiPV value ${multiPv}`)
    send(engine, 'isready')
    await waitFor(engine, (l) => l === 'readyok')
    send(engine, `position fen ${fen}`)

    const last = new Map()
    const bestmoveLine = await new Promise((resolve) => {
      send(engine, `go depth ${depth}`)
      waitFor(
        engine,
        (l) => l.startsWith('bestmove'),
        (l) => {
          const info = parseInfoLine(l)
          if (info) last.set(info.index, info)
        }
      ).then(resolve)
    })

    const bestmove = bestmoveLine.split(/\s+/)[1] ?? ''
    const whiteToMove = fen.split(' ')[1] !== 'b'
    const first = last.get(1)
    const result = lineResult(
      first?.score ?? null,
      first?.depth ?? null,
      first?.pv ?? [],
      bestmove === '(none)' ? '' : bestmove,
      whiteToMove
    )
    if (multiPv > 1) {
      result.lines = [...last.keys()]
        .sort((a, b) => a - b)
        .map((k) => {
          const info = last.get(k)
          return lineResult(info.score, info.depth, info.pv, info.pv[0] ?? '', whiteToMove)
        })
    }
    return result
  }

  engine.pending++
  const result = engine.queue.then(run).finally(() => {
    engine.pending--
  })
  engine.queue = result.catch(() => {})
  return result
}

const server = createServer((req, res) => {
  if (req.method !== 'POST') {
    res.writeHead(405).end()
    return
  }
  let body = ''
  req.on('data', (c) => (body += c))
  req.on('end', async () => {
    try {
      const { fen, depth = 15, multiPv = 1 } = JSON.parse(body)
      if (!fen || typeof fen !== 'string') {
        res.writeHead(400, { 'Content-Type': 'application/json' })
        res.end(JSON.stringify({ error: 'fen required' }))
        return
      }
      const lines = Number.isInteger(multiPv) ? Math.min(Math.max(multiPv, 1), 5) : 1
      const result = await evaluate(fen, Math.min(Math.max(depth, 1), 20), lines)
      res.writeHead(200, { 'Content-Type': 'application/json' })
      res.end(JSON.stringify(result))
    } catch (err) {
      res.writeHead(500, { 'Content-Type': 'application/json' })
      res.end(JSON.stringify({ error: String(err) }))
    }
  })
})

await init()
server.listen(PORT, '127.0.0.1', () => {
  console.log(`[shim] listening on http://127.0.0.1:${PORT}`)
})
