export const PROP_SOURCES = ['google', 'bing', 'search', 'ai', 'reddit', 'youtube', 'tiktok', 'instagram', 'discord', 'x', 'chess_com', 'lichess', 'github', 'other', 'direct'] as const
export type Source = (typeof PROP_SOURCES)[number]

const HOSTS: ReadonlyArray<[Source, readonly string[]]> = [
  ['ai', ['chatgpt.com', 'chat.openai.com', 'perplexity.ai', 'claude.ai', 'gemini.google.com', 'copilot.microsoft.com', 'grok.com', 'you.com', 'chat.deepseek.com']],
  ['bing', ['bing.com']],
  ['search', ['duckduckgo.com', 'search.brave.com', 'ecosia.org', 'yahoo.com', 'startpage.com', 'qwant.com', 'kagi.com', 'baidu.com', 'yandex.ru', 'yandex.com', 'ya.ru', 'search.naver.com']],
  ['reddit', ['reddit.com', 'redd.it', 'com.reddit.frontpage']],
  ['youtube', ['youtube.com', 'youtu.be', 'com.google.android.youtube']],
  ['tiktok', ['tiktok.com']],
  ['instagram', ['instagram.com']],
  ['discord', ['discord.com', 'discord.gg', 'discordapp.com']],
  ['x', ['x.com', 'twitter.com', 't.co']],
  ['chess_com', ['chess.com']],
  ['lichess', ['lichess.org']],
  ['github', ['github.com']],
]
const WORDS: Record<string, Source> = { twitter: 'x', yt: 'youtube', ig: 'instagram', chatgpt: 'ai', perplexity: 'ai', duckduckgo: 'search', 'chess.com': 'chess_com' }

const isSource = (word: string): word is Source => (PROP_SOURCES as readonly string[]).includes(word)

function fromHost(host: string): Source | null {
  for (const [source, names] of HOSTS) if (names.some(n => host === n || host.endsWith(`.${n}`))) return source
  return /^(?:[a-z0-9-]+\.)*google\.[a-z]{2,3}(?:\.[a-z]{2})?$/.test(host) || host === 'com.google.android.googlequicksearchbox' ? 'google' : null
}

export function sourceOf(page: string, referrer: string): Source | null {
  let here: URL
  try { here = new URL(page) } catch { return null }
  const said = (here.searchParams.get('utm_source') ?? '').trim().toLowerCase()
  if (said) return isSource(said) ? said : WORDS[said] ?? fromHost(said) ?? 'other'
  if (!referrer) return 'direct'
  try {
    const host = new URL(referrer).hostname.toLowerCase()
    return host === here.hostname ? null : fromHost(host) ?? 'other'
  } catch {
    return 'other'
  }
}

const KEY = 'chessics_from'

export function noteSource(): void {
  try {
    if (sessionStorage.getItem(KEY)) return
    const source = sourceOf(window.location.href, document.referrer)
    if (source) sessionStorage.setItem(KEY, source)
  } catch {  }
}

export function notedSource(): Source | undefined {
  try {
    const kept = sessionStorage.getItem(KEY)
    return kept && isSource(kept) ? kept : undefined
  } catch {
    return undefined
  }
}
