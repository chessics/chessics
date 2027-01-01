'use client'

import { useEffect } from 'react'
import { Analytics } from '@vercel/analytics/next'
import { scrubPageEvent } from '@/lib/analytics/page-url'
import { noteSource } from '@/lib/analytics/source'
import { pref } from '@/lib/settings/store'

export default function PageAnalytics() {
  useEffect(() => { if (pref('visits') !== 'off') noteSource() }, [])
  return <Analytics beforeSend={(event) => (pref('visits') === 'off' ? null : scrubPageEvent(event))} />
}
