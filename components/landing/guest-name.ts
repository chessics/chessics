import { createContext } from 'react'
import type { Platform } from '@/lib/guest-session'

export const GuestName = createContext<{ name: string; platform: Platform } | null>(null)
