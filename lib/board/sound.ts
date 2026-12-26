import { pref } from '@/lib/settings/store'
import type { Prefs } from '@/lib/settings/prefs'

export type BoardSound = 'move' | 'capture'

const LOUDNESS: Record<Prefs['sound'], number> = { off: 0, quiet: 0.28, full: 0.8 }

let context: AudioContext | null = null
let noise: AudioBuffer | null = null
let lastAt = 0

type WindowWithAudio = Window & { webkitAudioContext?: typeof AudioContext }

function audio(): AudioContext | null {
  if (typeof window === 'undefined') return null
  if (context) return context
  const Ctor = window.AudioContext ?? (window as WindowWithAudio).webkitAudioContext
  if (!Ctor) return null
  try {
    context = new Ctor()
  } catch {
    return null
  }
  return context
}

function noiseOf(ctx: AudioContext): AudioBuffer {
  if (noise) return noise
  noise = ctx.createBuffer(1, Math.round(ctx.sampleRate * 0.09), ctx.sampleRate)
  const data = noise.getChannelData(0)
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
  return noise
}

function knock(ctx: AudioContext, at: number, gain: number, pitch: number) {
  const out = ctx.createGain()
  out.gain.value = gain
  out.connect(ctx.destination)

  const click = ctx.createBufferSource()
  click.buffer = noiseOf(ctx)
  const band = ctx.createBiquadFilter()
  band.type = 'bandpass'
  band.frequency.value = pitch * 9
  band.Q.value = 1.1
  const clickGain = ctx.createGain()
  clickGain.gain.setValueAtTime(0.9, at)
  clickGain.gain.exponentialRampToValueAtTime(0.001, at + 0.045)
  click.connect(band).connect(clickGain).connect(out)
  click.start(at)
  click.stop(at + 0.09)

  const body = ctx.createOscillator()
  body.type = 'triangle'
  body.frequency.setValueAtTime(pitch * 1.35, at)
  body.frequency.exponentialRampToValueAtTime(pitch, at + 0.03)
  const bodyGain = ctx.createGain()
  bodyGain.gain.setValueAtTime(0.0001, at)
  bodyGain.gain.exponentialRampToValueAtTime(0.8, at + 0.004)
  bodyGain.gain.exponentialRampToValueAtTime(0.001, at + 0.1)
  body.connect(bodyGain).connect(out)
  body.start(at)
  body.stop(at + 0.12)
}

function run(play: (ctx: AudioContext, at: number) => void) {
  const ctx = audio()
  if (!ctx) return
  const go = () => play(ctx, ctx.currentTime + 0.005)
  if (ctx.state === 'running') go()
  else void ctx.resume().then(() => { if (ctx.state === 'running') go() }, () => undefined)
}

export function playBoardSound(sound: BoardSound | null, volume: Prefs['sound'] = pref('sound')) {
  const gain = LOUDNESS[volume]
  if (!sound || gain === 0 || typeof window === 'undefined') return
  const now = Date.now()
  if (now - lastAt < 40) return
  lastAt = now
  run((ctx, at) => {
    if (sound === 'capture') {
      knock(ctx, at, gain * 0.7, 250)
      knock(ctx, at + 0.055, gain, 165)
    } else knock(ctx, at, gain, 185)
  })
}

export function playChime(volume: Exclude<Prefs['chime'], 'off'> = 'full') {
  const loud = volume === 'quiet' ? 0.07 : 0.26
  run((ctx, start) => {
    ;[523.25, 783.99].forEach((pitch, i) => {
      const at = start + i * 0.16
      const osc = ctx.createOscillator()
      osc.type = 'sine'
      osc.frequency.value = pitch
      const gain = ctx.createGain()
      gain.gain.setValueAtTime(0.0001, at)
      gain.gain.exponentialRampToValueAtTime(loud, at + 0.02)
      gain.gain.exponentialRampToValueAtTime(0.0005, at + 0.9)
      osc.connect(gain).connect(ctx.destination)
      osc.start(at)
      osc.stop(at + 0.95)
    })
  })
}

const squaresOf = (fen: string) => fen.split(' ')[0].replace(/\d/g, (n) => '.'.repeat(Number(n))).replace(/\//g, '')

export function soundBetween(before: string, after: string): BoardSound | null {
  const a = squaresOf(before)
  const b = squaresOf(after)
  if (a === b || a.length !== b.length) return null
  let changed = 0
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) changed++
  if (changed > 4) return null
  const count = (s: string) => s.replace(/\./g, '').length
  const diff = Math.abs(count(a) - count(b))
  if (diff > 1) return null
  return diff === 1 ? 'capture' : 'move'
}
