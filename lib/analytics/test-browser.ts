export const TEST_COOKIE = 'chessics_test'

const SCRIPTED = /HeadlessChrome|Electron\/|^(?:curl|node|undici|Wget|python)\b/i

export function isTestRequest(headers: { get(name: string): string | null }): boolean {
  const cookies = (headers.get('cookie') ?? '').split(';').map((c) => c.trim())
  return cookies.includes(`${TEST_COOKIE}=1`) || SCRIPTED.test(headers.get('user-agent') ?? '')
}

export function markTestBrowser(): void {
  try {
    if (navigator.webdriver || new URLSearchParams(window.location.search).get('test') === '1') {
      document.cookie = `${TEST_COOKIE}=1; path=/; samesite=lax`
    }
  } catch {  }
}

export function isTestBrowser(): boolean {
  try {
    return isTestRequest({ get: (name) => (name === 'cookie' ? document.cookie : navigator.userAgent) })
  } catch {
    return false
  }
}
