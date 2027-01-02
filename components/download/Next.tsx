'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import landing from '@/components/landing/landing.module.css'
import type { Site } from '@/lib/insights/read'
import { saveGuestSession, STORAGE_MESSAGE } from '@/lib/guest-session'
import { scrollBehavior } from '@/lib/motion'
import s from './download.module.css'

export default function Next({ name, site, games, only, shown }: { name: string; site: Site; games: number; only: boolean;  shown: boolean }) {
  const router = useRouter(), [blocked, setBlocked] = useState(false)
  const start = () => {
    let has = false
    try { has = !!localStorage.getItem('chessics_session') } catch {  }
    if (has) { document.getElementById('close-title')?.scrollIntoView({ block: 'center', behavior: scrollBehavior() }); return }
    if (saveGuestSession(name, site)) router.push('/analyzing'); else setBlocked(true)
  }
  return (
    <div className={s.next}>
      <h3>Which mistake repeats in {shown ? 'these' : 'the newest'} {games} games?</h3>
      <button type="button" className={landing.primary} onClick={start}>Analyze {shown ? 'these' : 'the newest'} {games} games</button>
      <p className={s.small}>{only ? 'Newest blitz and rapid. ' : ''}Free, no account.</p>
      {blocked && <p role="alert" className={s.small}>{STORAGE_MESSAGE}</p>}
    </div>
  )
}
