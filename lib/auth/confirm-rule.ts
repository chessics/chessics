export const CONFIRM_FROM = 50
export const CONFIRM_EMAIL_CODE = 'confirm_email'
export const CODE_LENGTH = 6

interface Holder { email?: string | null; app_metadata?: Record<string, unknown> | null }

export function emailConfirmed(user: Holder | null | undefined): boolean {
  const email = user?.email?.toLowerCase()
  return !!email && user?.app_metadata?.confirmed_email === email
}
