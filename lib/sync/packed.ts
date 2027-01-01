import { gunzipSync, gzipSync } from 'node:zlib'

const PREFIX = 'gz1:'

export function packJson(value: unknown): string {
  return PREFIX + gzipSync(JSON.stringify(value)).toString('base64')
}

export function unpackJson(raw: unknown): unknown {
  if (typeof raw !== 'string') return raw ?? null
  return JSON.parse(raw.startsWith(PREFIX) ? gunzipSync(Buffer.from(raw.slice(PREFIX.length), 'base64')).toString('utf8') : raw)
}
