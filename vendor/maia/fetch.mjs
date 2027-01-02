// Gets the Maia-2 model file, which is too large for the repository, and checks it is the right one.
// A build keeps a copy in .next/cache, which Vercel carries from one build to the next.
//   node vendor/maia/fetch.mjs               always
//   node vendor/maia/fetch.mjs --if-playing  only with MAIA_PLAY=on (npm run build)
import { createHash } from 'node:crypto'
import { copyFileSync, existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const SHA = '10df30ee92b39e3fc890eaef9ab315b76ec63e7572e9cebb444b4392dc3f196c'
const NAME = 'maia2-rapid-fp16.onnx'
const URL_ = `https://huggingface.co/gyeongsu11/maia2-rapid-onnx/resolve/ae55b51c6b78efe4dfa800a550a7c00cd3990f1b/${NAME}`

const here = dirname(fileURLToPath(import.meta.url))
const file = join(here, NAME)
const kept = join(here, '..', '..', '.next', 'cache', 'maia', NAME)
const right = path => existsSync(path) && createHash('sha256').update(readFileSync(path)).digest('hex') === SHA
const put = (path, write) => {
  mkdirSync(dirname(path), { recursive: true })
  write(`${path}.part`)
  renameSync(`${path}.part`, path)
}

if (process.argv.includes('--if-playing') && process.env.MAIA_PLAY !== 'on') process.exit(0)

if (!right(file)) {
  if (right(kept)) put(file, to => copyFileSync(kept, to))
  else {
    for (let attempt = 1; ; attempt++) {
      try {
        const res = await fetch(URL_, { signal: AbortSignal.timeout(120_000) })
        if (!res.ok) throw new Error(`answered ${res.status}`)
        const bytes = Buffer.from(await res.arrayBuffer())
        if (createHash('sha256').update(bytes).digest('hex') !== SHA) throw new Error('sent a different file')
        put(file, to => writeFileSync(to, bytes))
        break
      } catch (err) {
        if (attempt === 4) {
          console.error(`Maia: huggingface.co ${err.message}. To build without play, set MAIA_PLAY=off.`)
          process.exit(1)
        }
        await new Promise(r => setTimeout(r, attempt * 3000))
      }
    }
  }
}
if (!right(kept)) put(kept, to => copyFileSync(file, to))
console.log('Maia: model in place.')
