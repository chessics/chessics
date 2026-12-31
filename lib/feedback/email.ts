import { CONTACT_EMAIL, siteUrl } from '@/lib/site'
import { screenshotBytes, type FeedbackMessage } from './message'

export interface FeedbackSender {
  userId: string | null
  replyTo: string | null
  browser: string | null
  version: string | null
}

type Env = Record<string, string | undefined>

const SEND_URL = 'https://api.resend.com/emails'
const TIMEOUT_MS = 6000

export function feedbackEmail(m: FeedbackMessage, from: FeedbackSender, env: Env = process.env) {
  const first = m.message.split('\n')[0]!
  const title = first.length > 70 ? `${first.slice(0, 69).trimEnd()}…` : first
  const about = [
    m.page && `Page: ${siteUrl(env).origin}${m.page}`,
    m.fen && `Board: https://lichess.org/analysis/${m.fen.replace(/ /g, '_')}`,
    m.facts,
  ].filter(Boolean)
  const who = [
    from.userId ? `Account: ${from.userId}` : 'No account',
    from.replyTo ? 'Reply to this email to answer them.' : 'They left no address, so there is no way to answer.',
    m.screen && `Screen: ${m.screen}`,
    from.browser && `Browser: ${from.browser}`,
    from.version && `Version: ${from.version}`,
  ].filter(Boolean)
  return {
    from: env.FEEDBACK_FROM?.trim() || 'Chessics feedback <feedback@chessics.com>',
    to: [env.FEEDBACK_TO?.trim() || CONTACT_EMAIL],
    subject: `${m.fen ? 'Problem on a board' : 'Feedback'}: ${title}`,
    text: [m.message, about.join('\n'), who.join('\n')].filter(Boolean).join('\n\n———\n\n'),
    ...(from.replyTo ? { reply_to: from.replyTo } : {}),
    ...(m.screenshot ? { attachments: [{ filename: 'screenshot.jpg', content: screenshotBytes(m.screenshot) }] } : {}),
  }
}

export async function sendFeedbackEmail(m: FeedbackMessage, from: FeedbackSender, env: Env = process.env, post: typeof fetch = fetch): Promise<boolean> {
  const key = env.RESEND_API_KEY?.trim()
  if (!key) {
    console.error('[feedback] RESEND_API_KEY is not set; no email was sent')
    return false
  }
  try {
    const res = await post(SEND_URL, {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(feedbackEmail(m, from, env)),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    })
    if (!res.ok) console.error('[feedback] the email was refused:', res.status, (await res.text().catch(() => '')).slice(0, 200))
    return res.ok
  } catch (err) {
    console.error('[feedback] the email did not go:', err instanceof Error ? err.message : err)
    return false
  }
}
