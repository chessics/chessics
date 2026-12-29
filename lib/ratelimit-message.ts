export const TOO_MANY_REQUESTS_CODE = 'too_many_requests'

export const TOO_MANY_REQUESTS_MESSAGE = 'Too many requests just now. Try again in a minute.'

export const DAILY_CAP_CODE = 'daily_analysis_cap'

export function dailyCapMessage(seconds: number): string {
  const usedUp = "Today's free analyses are used up."
  if (!Number.isFinite(seconds) || seconds <= 0 || seconds > 86400) return usedUp
  if (seconds < 3600) return `${usedUp} It opens again in less than an hour.`
  const hours = Math.round(seconds / 3600)
  return `${usedUp} It opens again in about ${hours} ${hours === 1 ? 'hour' : 'hours'}.`
}

export const OWN_LIMIT_CODE = 'own_limit'

const about = (n: number, unit: string) => `about ${n} ${unit}${n === 1 ? '' : 's'}`

export function ownLimitMessage(seconds: number): string {
  const reached = "You've reached the limit for new analyses."
  if (!Number.isFinite(seconds) || seconds <= 0 || seconds > 86400) return reached
  const wait = seconds < 3600 ? about(Math.ceil(seconds / 60), 'minute') : about(Math.round(seconds / 3600), 'hour')
  return `${reached} You can analyze more in ${wait}.`
}

export const GUEST_CAP_CODE = 'guest_analysis_cap'

export function guestCapMessage(seconds: number): string {
  const usedUp = "Today's analyses without an account are used up."
  if (!Number.isFinite(seconds) || seconds <= 0 || seconds > 86400) return usedUp
  const wait = seconds < 3600 ? 'less than an hour' : about(Math.round(seconds / 3600), 'hour')
  return `${usedUp} They open again in ${wait}.`
}

export function limitMessage(code: unknown, seconds: number): string | null {
  if (code === DAILY_CAP_CODE) return dailyCapMessage(seconds)
  if (code === OWN_LIMIT_CODE) return ownLimitMessage(seconds)
  if (code === GUEST_CAP_CODE) return guestCapMessage(seconds)
  return null
}

export interface LimitNotice { title: string; why: string }

export function limitNotice(code: unknown, seconds: number, signedIn: boolean): LimitNotice | null {
  const wait = !Number.isFinite(seconds) || seconds <= 0 || seconds > 86400
    ? 'later'
    : seconds < 3600 ? `in ${about(Math.ceil(seconds / 60), 'minute')}` : `in ${about(Math.round(seconds / 3600), 'hour')}`
  if (code === OWN_LIMIT_CODE) {
    return signedIn
      ? { title: `You can analyze more ${wait}`, why: 'You’ve reached the limit for new reports.' }
      : { title: 'Sign up to keep analyzing now', why: `You’ve reached the limit without an account.${wait === 'later' ? '' : ` It\u00a0ends ${wait}.`}` }
  }
  if (code === GUEST_CAP_CODE) {
    return { title: 'Sign up to analyze your games now', why: `Today’s reports without an account are used up. More open ${wait}.` }
  }
  if (code === DAILY_CAP_CODE) return { title: `New reports open ${wait}`, why: 'Chessics has reached its limit for today.' }
  return null
}

export function failureMessage(status: number, otherwise: string): string {
  return status === 429 ? TOO_MANY_REQUESTS_MESSAGE : otherwise
}
