'use client'

import { Analytics } from '@vercel/analytics/next'
import { scrubPageEvent } from '@/lib/analytics/page-url'
import { pref } from '@/lib/settings/store'

export default function PageAnalytics() {
  return <Analytics beforeSend={(event) => (pref('visits') === 'off' ? null : scrubPageEvent(event))} />
}
