import { createHmac, randomInt, timingSafeEqual } from 'node:crypto'
import { CONTACT_EMAIL } from '@/lib/site'
import { CODE_LENGTH } from './confirm-rule'

export const CODE_TTL_S = 600
export const MAX_TRIES = 5

export interface CodeStore {
  set(key: string, value: string, opts: { ex: number }): Promise<unknown>
  get(key: string): Promise<unknown>
  incr(key: string): Promise<number>
  expire(key: string, seconds: number): Promise<unknown>
  del(...keys: string[]): Promise<unknown>
}

const codeKey = (userId: string) => `email-code:${userId}`
const triesKey = (userId: string) => `email-code:${userId}:tries`

function hash(code: string, userId: string, email: string): string {
  const secret = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!secret) throw new Error('SUPABASE_SERVICE_ROLE_KEY is not set')
  return createHmac('sha256', secret).update(`email-code\n${userId}\n${email.toLowerCase()}\n${code}`).digest('hex')
}

export async function makeCode(store: CodeStore, userId: string, email: string): Promise<string> {
  const code = String(randomInt(0, 10 ** CODE_LENGTH)).padStart(CODE_LENGTH, '0')
  await store.del(triesKey(userId))
  await store.set(codeKey(userId), hash(code, userId, email), { ex: CODE_TTL_S })
  return code
}

export async function checkCode(store: CodeStore, userId: string, email: string, code: string): Promise<'ok' | 'wrong' | 'gone'> {
  const kept = await store.get(codeKey(userId))
  if (typeof kept !== 'string') return 'gone'
  const tries = await store.incr(triesKey(userId))
  if (tries === 1) await store.expire(triesKey(userId), CODE_TTL_S)
  if (tries > MAX_TRIES) {
    await store.del(codeKey(userId))
    return 'gone'
  }
  const given = Buffer.from(hash(code, userId, email))
  const right = Buffer.from(kept)
  if (given.length !== right.length || !timingSafeEqual(given, right)) return tries === MAX_TRIES ? 'gone' : 'wrong'
  await store.del(codeKey(userId), triesKey(userId))
  return 'ok'
}

const LIGHT = '#dfba85', DARK = '#7a4f28'

export function codeEmail(code: string, to: string) {
  const squares = code.split('').map((digit, i) =>
    `<td width="52" height="60" align="center" valign="middle" bgcolor="${i % 2 ? LIGHT : DARK}" style="width:52px;height:60px;background:${i % 2 ? LIGHT : DARK};color:${i % 2 ? '#25231e' : '#fbf3df'};font:500 34px/60px Palatino,'Palatino Linotype','Times New Roman',serif">${digit}</td>`).join('')
  const sans = "font-family:-apple-system,'Segoe UI',Helvetica,Arial,sans-serif"
  return {
    from: 'Chessics <hello@chessics.com>',
    to: [to],
    reply_to: CONTACT_EMAIL,
    subject: `${code} is your Chessics code`,
    text: `${code}\n\nType this code on Chessics to confirm your email. It works for ${CODE_TTL_S / 60} minutes.\n\nIf you didn’t ask for it, you can ignore this email.`,
    html: `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"></head><body style="margin:0;padding:0;background:#ffffff">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td align="left" style="padding:32px 24px;${sans};color:#25231e">
<p style="margin:0 0 28px;font:500 22px/1.2 Georgia,'Times New Roman',serif">chessics</p>
<p style="margin:0 0 18px;font-size:16px;line-height:1.5">Type this code on Chessics to confirm your email.</p>
<table role="presentation" cellpadding="0" cellspacing="0" border="0" aria-label="${code}"><tr>${squares}</tr></table>
<p style="margin:18px 0 0;font-size:14px;line-height:1.5;color:#5c574b">It works for ${CODE_TTL_S / 60} minutes. If you didn’t ask for it, you can ignore this email.</p>
</td></tr></table></body></html>`,
  }
}

export async function sendCodeEmail(code: string, to: string, post: typeof fetch = fetch): Promise<boolean> {
  const key = process.env.RESEND_API_KEY?.trim()
  if (!key) {
    console.error('[email-code] RESEND_API_KEY is not set; no email was sent')
    return false
  }
  try {
    const res = await post('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(codeEmail(code, to)),
      signal: AbortSignal.timeout(6000),
    })
    if (!res.ok) console.error('[email-code] the email was refused:', res.status)
    return res.ok
  } catch (err) {
    console.error('[email-code] the email did not go:', err instanceof Error ? err.name : 'unknown')
    return false
  }
}
