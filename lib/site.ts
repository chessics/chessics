export const SITE_NAME = 'Chessics'
export const HOME_TITLE = 'Find the chess mistakes you repeat, free · Chessics'

export const SITE_TAGLINE = 'Find the move behind the blunder.'

export const SITE_DESCRIPTION =
  'Review 10 to 100 chess games at once from Chess.com or Lichess, or just one. Find the mistakes you repeat and practice positions from your own games. Free, and you can start without an account.'

export const NOT_IN_SEARCH = { robots: { index: false, follow: true } } as const

export const PUBLIC_PATHS = ['/', '/game-review', '/analyze-chess-games', '/where-chess-games-are-lost', '/hanging-pieces', '/guides/chess-com-insights', '/guides/what-is-a-miss-in-chess', '/download-chess-games', '/about', '/example', '/privacy'] as const

export const CONTACT_EMAIL = 'adrian@chessics.com'

export function siteJsonLd(base: URL = siteUrl()): Record<string, unknown> {
  return {
    '@context': 'https://schema.org',
    '@type': 'WebApplication',
    name: SITE_NAME,
    url: new URL('/', base).toString(),
    description: SITE_DESCRIPTION,
    applicationCategory: 'GameApplication',
    genre: 'Chess game analysis',
    operatingSystem: 'Any (runs in the browser)',
    browserRequirements: 'Requires JavaScript',
    isAccessibleForFree: true,
    license: 'https://www.gnu.org/licenses/agpl-3.0.html',
    offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
  }
}

export function homeJsonLd(base: URL = siteUrl()): Record<string, unknown> {
  const home = new URL('/', base).toString()
  const { '@context': context, ...app } = siteJsonLd(base)
  return {
    '@context': context,
    '@graph': [
      { '@type': 'WebSite', '@id': `${home}#website`, name: SITE_NAME, alternateName: base.host, url: home, publisher: { '@id': `${home}#org` } },
      { '@type': 'Organization', '@id': `${home}#org`, name: SITE_NAME, url: home, logo: new URL('/apple-icon.png', base).toString() },
      { ...app, publisher: { '@id': `${home}#org` } },
    ],
  }
}

export function jsonLdScript(data: Record<string, unknown>): string {
  return JSON.stringify(data).replace(/</g, '\\u003c')
}

type Env = Record<string, string | undefined>

function origin(value: string | undefined, assumeHttps: boolean): URL | null {
  const raw = value?.trim()
  if (!raw) return null
  try {
    const url = new URL(assumeHttps && !/^[a-z]+:\/\//i.test(raw) ? `https://${raw}` : raw)
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return null
    return new URL(url.origin)
  } catch {
    return null
  }
}

export function siteUrl(env: Env = process.env): URL {
  return (
    origin(env.NEXT_PUBLIC_SITE_URL, false) ??
    origin(env.VERCEL_PROJECT_PRODUCTION_URL, true) ??
    origin(env.VERCEL_URL, true) ??
    new URL(`http://localhost:${env.PORT || 3000}`)
  )
}
