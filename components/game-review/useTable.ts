'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { prefersReducedMotion } from '@/lib/motion'
import type { Box, Table } from './table'

export type TableState = 'waiting' | 'ready' | 'flat'

function canShow(): boolean {
  if (prefersReducedMotion() || (navigator.hardwareConcurrency ?? 2) < 4) return false
  if ((navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData) return false
  try { return !!document.createElement('canvas').getContext('webgl2') } catch { return false }
}

export function useTable(wanted: boolean, look?: { top?: string; frame?: string }) {
  const dressed = useRef(look)
  const canvas = useRef<HTMLCanvasElement>(null)
  const table = useRef<Table | null>(null)
  const [state, setState] = useState<TableState>('waiting')
  const [size, setSize] = useState(0)

  useEffect(() => {
    const el = canvas.current
    if (!wanted || !el) return
    if (!canShow()) { setState('flat'); return }
    let gone = false
    let watch: ResizeObserver | null = null
    const light = window.matchMedia('(pointer: coarse)').matches
    import('./table').then(m => m.createTable(el, { ...dressed.current, light, onLost: () => setState('flat') })).then(made => {
      if (gone) return made.dispose()
      table.current = made
      const fit = () => { if (el.clientWidth && el.clientHeight) { made.resize(el.clientWidth, el.clientHeight); setSize(n => n + 1) } }
      fit()
      watch = new ResizeObserver(fit)
      watch.observe(el)
      setState('ready')
    }).catch(() => { if (!gone) setState('flat') })
    return () => {
      gone = true
      watch?.disconnect()
      table.current?.dispose()
      table.current = null
      setState('waiting')
    }
  }, [wanted])

  const boxOf = useCallback((el: Element | null | undefined): Box | null => {
    const on = canvas.current?.getBoundingClientRect(), at = el?.getBoundingClientRect()
    return on && at && at.width && at.height ? { x: at.left - on.left, y: at.top - on.top, width: at.width, height: at.height } : null
  }, [])
  return { canvas, table, state, size, boxOf }
}
