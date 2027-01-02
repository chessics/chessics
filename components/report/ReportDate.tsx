'use client'

import { useDisplayTimeZone } from '@/lib/use-display-time-zone'

export default function ReportDate({ iso }: { iso: string }) {
  const timeZone = useDisplayTimeZone()
  return <>{new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone })}</>
}
