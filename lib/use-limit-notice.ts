import { useEffect, useState } from 'react'
import { limitNotice, type LimitNotice } from '@/lib/ratelimit-message'
import { landingErrorMessage } from '@/lib/sync/poll'

export function useLimitNotice(code: string | null, retryAt: string | null, signedIn = false): LimitNotice | null {
  const [, setChecked] = useState(0)
  const notice = landingErrorMessage(code, retryAt) ? limitNotice(code, (Number(retryAt) - Date.now()) / 1000, signedIn) : null
  const limited = notice !== null
  useEffect(() => {
    if (!limited) return
    const t = setInterval(() => setChecked((n) => n + 1), 15_000)
    return () => clearInterval(t)
  }, [limited])
  return notice
}
