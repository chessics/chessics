'use client'

import { useCallback, useEffect, useRef } from 'react'
import s from './captcha.module.css'

const SITE_KEY = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY
const SRC = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'
const GIVE_UP_MS = 90_000

export const CAPTCHA_FAILED = 'We could not check that you are a person. Turn off any blocker for this page and try again.'

interface Turnstile {
  render(el: HTMLElement, options: Record<string, unknown>): string
  execute(widget: string): void
  reset(widget: string): void
  remove(widget: string): void
}
declare global { interface Window { turnstile?: Turnstile } }

let script: Promise<Turnstile | null> | null = null

function load(): Promise<Turnstile | null> {
  if (!SITE_KEY) return Promise.resolve(null)
  script ??= new Promise((resolve) => {
    const el = document.createElement('script')
    el.src = SRC
    el.async = true
    el.onload = () => resolve(window.turnstile ?? null)
    el.onerror = () => { script = null; el.remove(); resolve(null) }
    document.head.append(el)
  })
  return script
}

export function useCaptcha() {
  const box = useRef<HTMLDivElement>(null)
  const widget = useRef<string | null>(null)
  const settle = useRef<(token?: string) => void>(() => {})

  useEffect(() => () => {
    settle.current()
    if (widget.current) window.turnstile?.remove(widget.current)
    widget.current = null
  }, [])

  const token = useCallback(async (): Promise<string | undefined> => {
    const turnstile = await load()
    const el = box.current
    if (!turnstile || !el) return undefined
    return new Promise((resolve) => {
      const timer = window.setTimeout(() => settle.current(), GIVE_UP_MS)
      settle.current = (value) => { window.clearTimeout(timer); resolve(value) }
      const none = () => { settle.current(); return true }
      if (widget.current) turnstile.reset(widget.current)
      else widget.current = turnstile.render(el, {
        sitekey: SITE_KEY,
        execution: 'execute',
        appearance: 'interaction-only',
        size: (el.parentElement?.clientWidth ?? 300) < 300 ? 'compact' : 'flexible',
        'before-interactive-callback': () => {
          el.dataset.asking = ''
          window.setTimeout(() => el.scrollIntoView({ block: 'nearest' }), 300)
        },
        'after-interactive-callback': () => { delete el.dataset.asking },
        callback: (value: string) => settle.current(value),
        'error-callback': none,
        'timeout-callback': none,
        'unsupported-callback': none,
      })
      turnstile.execute(widget.current)
    })
  }, [])

  return { token, preload: load, slot: SITE_KEY ? <div ref={box} className={s.captcha} /> : null }
}
