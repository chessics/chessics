'use client'

import { useEffect } from 'react'

const KEY = 'chessics:keys'
const FRESH_MS = 10_000

export function useKeyboardMark(): void {
  useEffect(() => {
    const root = document.documentElement
    try {
      if (Date.now() - Number(sessionStorage.getItem(KEY) ?? 0) < FRESH_MS) root.setAttribute('data-keyboard', '')
      sessionStorage.removeItem(KEY)
    } catch {  }
    const by = (e: Event) => { root.toggleAttribute('data-keyboard', e.type === 'keydown') }
    const leave = () => {
      try { if (root.hasAttribute('data-keyboard')) sessionStorage.setItem(KEY, String(Date.now())) } catch {  }
    }
    const on = ['keydown', 'pointerdown'] as const
    on.forEach(type => window.addEventListener(type, by, true))
    window.addEventListener('pagehide', leave)
    return () => {
      on.forEach(type => window.removeEventListener(type, by, true))
      window.removeEventListener('pagehide', leave)
    }
  }, [])
}

export const byKeyboard = () => document.documentElement.hasAttribute('data-keyboard')
