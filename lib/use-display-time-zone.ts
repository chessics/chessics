'use client'

import { useEffect, useState } from 'react'

export function useDisplayTimeZone(): string | undefined {
  const [timeZone, setTimeZone] = useState<string | undefined>('UTC')
  useEffect(() => setTimeZone(undefined), [])
  return timeZone
}
