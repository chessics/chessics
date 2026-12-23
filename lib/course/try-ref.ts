import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from 'node:crypto'

const INFO = 'chessics course try ref v1'
const SALT = 'chessics'
const IV = 12
const TAG = 16
export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
export const TRY_REF = /^[A-Za-z0-9_-]{40,200}$/

export interface TryTarget {
  gameId: string
  ply: number
}

export function tryRefKey(secret: string | undefined = process.env.SUPABASE_SERVICE_ROLE_KEY): Buffer | null {
  if (!secret) return null
  return Buffer.from(hkdfSync('sha256', secret, SALT, INFO, 32))
}

export function sealTry(key: Buffer, userId: string, t: TryTarget): string {
  return sealText(key, userId, `${t.gameId}:${t.ply}`)
}

export function sealText(key: Buffer, userId: string, text: string): string {
  const iv = randomBytes(IV)
  const cipher = createCipheriv('aes-256-gcm', key, iv)
  cipher.setAAD(Buffer.from(userId, 'utf8'))
  const body = Buffer.concat([cipher.update(text, 'utf8'), cipher.final()])
  return Buffer.concat([iv, cipher.getAuthTag(), body]).toString('base64url')
}

export function openText(key: Buffer, userId: string, ref: unknown): string | null {
  if (typeof ref !== 'string' || !TRY_REF.test(ref)) return null
  try {
    const buf = Buffer.from(ref, 'base64url')
    if (buf.length <= IV + TAG || buf.toString('base64url') !== ref) return null
    const decipher = createDecipheriv('aes-256-gcm', key, buf.subarray(0, IV))
    decipher.setAAD(Buffer.from(userId, 'utf8'))
    decipher.setAuthTag(buf.subarray(IV, IV + TAG))
    return Buffer.concat([decipher.update(buf.subarray(IV + TAG)), decipher.final()]).toString('utf8')
  } catch {
    return null
  }
}

export function openTry(key: Buffer, userId: string, ref: unknown): TryTarget | null {
  const text = openText(key, userId, ref)
  if (text === null) return null
  const [gameId, plyText, extra] = text.split(':')
  const ply = Number(plyText)
  if (extra !== undefined || !UUID.test(gameId ?? '') || !/^[1-9][0-9]{0,3}$/.test(plyText ?? '')) return null
  return { gameId, ply }
}
