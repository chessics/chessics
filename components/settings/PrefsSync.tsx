'use client'

import { useEffect } from 'react'
import { leaveAccount, meetAccount } from '@/lib/settings/store'

export default function PrefsSync({ accountId, remote }: { accountId: string | null; remote: unknown }) {
  useEffect(() => {
    if (accountId) meetAccount(accountId, remote)
    else leaveAccount()
  }, [accountId]) // eslint-disable-line react-hooks/exhaustive-deps
  return null
}
