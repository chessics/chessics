export const LEAKED_PASSWORD = 'That password was in a data breach on another site. Choose a different one.'

const TIMEOUT_MS = 2500

export async function leakedPassword(password: string, ask: typeof fetch = fetch): Promise<boolean> {
  const stop = new AbortController()
  const timer = setTimeout(() => stop.abort(), TIMEOUT_MS)
  try {
    const digest = await crypto.subtle.digest('SHA-1', new TextEncoder().encode(password))
    const hash = Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('').toUpperCase()
    const res = await ask(`https://api.pwnedpasswords.com/range/${hash.slice(0, 5)}`, {
      headers: { 'Add-Padding': 'true' }, signal: stop.signal, cache: 'no-store', referrerPolicy: 'no-referrer',
    })
    if (!res.ok) return false
    return (await res.text()).split('\n').some((line) => {
      const [suffix, count] = line.trim().split(':')
      return suffix === hash.slice(5) && Number(count) > 0
    })
  } catch {
    return false
  } finally {
    clearTimeout(timer)
  }
}
