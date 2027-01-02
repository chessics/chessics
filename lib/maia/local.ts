import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { Chess } from 'chess.js'
import { encodePosition, PLANES, ratingGroup, readPolicy } from './encode'
import { MaiaError, type MaiaClient } from './client'

const HERE = join(process.cwd(), 'vendor', 'maia')
export const MAIA_FILE = join(HERE, 'maia2-rapid-fp16.onnx')
export const MAIA_MOVES = join(HERE, 'moves.json')
export const LOCAL_MAIA_MODEL = 'maia2-rapid'

export type Forward = (planes: Float32Array, mover: number, other: number) => Promise<ArrayLike<number>>

async function loadForward(): Promise<Forward> {
  const [ort, model] = await Promise.all([import('onnxruntime-web'), readFile( MAIA_FILE)])
  ort.env.wasm.numThreads = 1
  const session = await ort.InferenceSession.create(model, { executionProviders: ['wasm'] })
  const group = (g: number) => new ort.Tensor('int64', BigInt64Array.of(BigInt(g)), [1])
  return async (planes, mover, other) => {
    const out = await session.run({ boards: new ort.Tensor('float32', planes, [1, PLANES, 8, 8]), elo_self: group(mover), elo_oppo: group(other) })
    return out.logits.data as Float32Array
  }
}

const loadMoves = async () => new Map((JSON.parse(await readFile( MAIA_MOVES, 'utf8')) as string[]).map((uci, i) => [uci, i]))

export function createLocalMaiaClient(load: () => Promise<Forward> = loadForward): MaiaClient & { warm: () => Promise<void> } {
  let ready: Promise<{ forward: Forward; index: Map<string, number> }> | null = null
  const start = () => {
    ready ??= Promise.all([load(), loadMoves()]).then(([forward, index]) => ({ forward, index }))
    ready.catch(() => { ready = null })
    return ready
  }
  return {
    warm: async () => { await start() },
    async policy({ fen, elo_self, elo_oppo }) {
      let board: Chess
      try {
        board = new Chess(fen)
      } catch {
        throw new MaiaError('invalid_fen', 'not a FEN chess.js accepts')
      }
      if (!Number.isFinite(elo_self) || !Number.isFinite(elo_oppo)) throw new MaiaError('bad_elo', 'ratings must be numbers')
      const legal = board.moves({ verbose: true }).map(m => m.from + m.to + (m.promotion ?? ''))
      if (legal.length === 0) throw new MaiaError('game_over', 'the game is over in this position')
      try {
        const { forward, index } = await start()
        const began = performance.now()
        const logits = await forward(encodePosition(fen), ratingGroup(elo_self), ratingGroup(elo_oppo))
        return { moves: readPolicy(logits, legal, board.turn() === 'b', index), model: LOCAL_MAIA_MODEL, ms: performance.now() - began }
      } catch (err) {
        throw new MaiaError('unavailable', err instanceof Error ? err.message : String(err))
      }
    },
  }
}

export const localMaia = createLocalMaiaClient()
