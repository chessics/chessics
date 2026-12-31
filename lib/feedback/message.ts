export interface FeedbackBoard {
  fen: string
  side: 'white' | 'black'
  arrow?: readonly [string, string]
  last?: readonly [string, string]
}

export interface FeedbackAbout {
  board?: FeedbackBoard
  facts?: readonly string[]
}

export interface FeedbackMessage {
  message: string
  email: string | null
  page: string | null
  facts: string | null
  fen: string | null
  screenshot: string | null
  screen: string | null
}

export const MAX_MESSAGE = 4000
export const MAX_FACTS = 1500
export const MAX_SCREENSHOT = 1_400_000
export const MAX_BODY = 1_500_000

const JPEG = 'data:image/jpeg;base64,'
const JPEG_START = '/9j/'

const FEN = /^[pnbrqkPNBRQK1-8/]{15,80} [wb] (?:-|[KQkqA-Ha-h]{1,4}) (?:-|[a-h][36])(?: \d{1,3} \d{1,3})?$/
const EMAIL = /^[^\s@<>,;:"]{1,64}@[^\s@<>,;:"]{1,190}\.[^\s@<>,;:".]{2,24}$/

export const isEmail = (value: string) => EMAIL.test(value)

// eslint-disable-next-line no-control-regex
const plain = (value: string) => value.replace(/\r\n?/g, '\n').replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, ' ').trim()

const text = (value: unknown, max: number): string | null => {
  if (typeof value !== 'string') return null
  return plain(value).slice(0, max).replace(/[\ud800-\udbff]$/, '') || null
}

const line = (value: unknown, max: number): string | null => text(value, max)?.replace(/\s+/g, ' ') ?? null

export type Refusal = 'no_message' | 'bad_email' | 'bad_screenshot'

export function readMessage(body: Record<string, unknown>): FeedbackMessage | { refused: Refusal } {
  const message = text(body.message, MAX_MESSAGE)
  if (!message) return { refused: 'no_message' }
  const email = line(body.email, 300)
  if (email && !isEmail(email)) return { refused: 'bad_email' }
  const shot = body.screenshot ?? null
  if (shot !== null && !isScreenshot(shot)) return { refused: 'bad_screenshot' }
  const page = line(body.page, 200)
  const fen = line(body.fen, 100)
  return {
    message,
    email,
    page: page?.startsWith('/') ? page.split(/[?#]/)[0]! : null,
    facts: text(body.facts, MAX_FACTS),
    fen: fen && FEN.test(fen) ? fen : null,
    screenshot: shot,
    screen: line(body.screen, 40),
  }
}

function isScreenshot(value: unknown): value is string {
  return typeof value === 'string' && value.length <= MAX_SCREENSHOT && value.startsWith(JPEG + JPEG_START) && /^[A-Za-z0-9+/]+={0,2}$/.test(value.slice(JPEG.length))
}

export const screenshotBytes = (dataUrl: string) => dataUrl.slice(JPEG.length)
