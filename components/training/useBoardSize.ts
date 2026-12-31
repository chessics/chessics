import { useEffect, useLayoutEffect, useState } from 'react'

export const useMeasure = typeof window === 'undefined' ? useEffect : useLayoutEffect

export function boardSizeForColumn(width: number, stacked: 'beside-bar' | 'above-bar'): number {
  if (width < 700 && stacked === 'above-bar') return width
  const available = width >= 700 ? width - 300 : width - 24
  return Math.min(width, Math.max(260, Math.min(560, Math.floor(available))))
}

const CHROME_HEIGHT = 56 + 48
const GUTTER = 36
export const STAGE_BOARD_MAX = 920
const SHORT_WINDOW = 500

export function stageBoardSize(width: number, windowHeight: number): number {
  if (windowHeight < SHORT_WINDOW) return Math.floor(Math.max(200, Math.min(windowHeight - 72, width - 16 - 220)) / 8) * 8
  const room = Math.max(280, windowHeight - CHROME_HEIGHT)
  if (width < 700) return Math.floor(width / 8) * 8
  const panel = width < 820 ? 272 : width < 1100 ? 320 : 360
  return Math.floor(Math.min(STAGE_BOARD_MAX, room, width - GUTTER - panel) / 8) * 8
}

export function introBoardSize(size: number, windowWidth: number, windowHeight: number): number {
  if (windowWidth >= 640 || windowHeight < SHORT_WINDOW || windowHeight >= 740) return size
  return Math.min(size, Math.floor(Math.max(176, windowHeight - 452) / 8) * 8)
}

export function useBoardSize(ref: React.RefObject<HTMLDivElement | null>, stacked: 'beside-bar' | 'above-bar' = 'beside-bar'): number {
  const [size, setSize] = useState(480)
  useMeasure(() => {
    const el = ref.current
    if (!el) return
    const measure = () =>
      setSize(stacked === 'above-bar' ? stageBoardSize(el.clientWidth, window.innerHeight) : boardSizeForColumn(el.clientWidth, stacked))
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    window.addEventListener('resize', measure)
    return () => {
      ro.disconnect()
      window.removeEventListener('resize', measure)
    }
  }, [ref, stacked])
  return size
}
