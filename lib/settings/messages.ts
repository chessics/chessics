import { LEAKED_PASSWORD } from '@/lib/auth/leaked-password'

export const MIN_PASSWORD = 8
export const SHORT_PASSWORD = `Use at least ${MIN_PASSWORD} characters.`

export function settingsError(code: string | undefined): string {
  switch (code) {
    case 'wrong_password':
      return 'That isn’t your current password.'
    case 'short_password':
      return SHORT_PASSWORD
    case 'leaked_password':
      return LEAKED_PASSWORD
    case 'same_password':
      return 'That is already your password.'
    case 'weak_password':
      return 'Choose a stronger password.'
    case 'invalid_email':
      return 'That doesn’t look like an email address.'
    case 'same_email':
      return 'That is already your email.'
    case 'email_taken':
      return 'Another account uses that email.'
    case 'too_many_requests':
      return 'Too many tries. Wait a few minutes and try again.'
    case 'unauthorized':
      return 'You’ve been signed out. Sign in and try again.'
    case 'unfinished':
      return 'It isn’t all deleted yet. Press the button again to finish.'
    default:
      return 'That didn’t work. Try again.'
  }
}
