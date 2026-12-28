import { useEffect, useState } from 'react'

export const TOO_MANY = 'Too many attempts. Wait a few minutes and try again.'

export type AuthError = { text: React.ReactNode; field?: 'email' | 'password' }

export function useAuthError(loading: boolean) {
  const [error, setError] = useState<AuthError | null>(null)
  useEffect(() => {
    if (!error || loading) return
    document.querySelector<HTMLElement>(error.field ? `#auth-${error.field}` : 'form [type=submit]')?.focus()
  }, [error, loading])
  return [error, setError] as const
}
