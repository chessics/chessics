'use client'

import { useSyncExternalStore } from 'react'
import { rawPlaces, readPlaces } from '@/lib/course/place'

const listen = (changed: () => void) => {
  window.addEventListener('storage', changed)
  return () => window.removeEventListener('storage', changed)
}

export const usePlaces = () => readPlaces(useSyncExternalStore(listen, () => rawPlaces(), () => null))
