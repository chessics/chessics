import type { LibraryGame } from '@/lib/games/read-accuracy'
import type { AccountPlatform } from '@/lib/accounts/rules'

export const IMPORT_STREAM_TYPE = 'application/x-ndjson'

export type ImportEvent =
  | { type: 'start'; sites: AccountPlatform[] }
  | { type: 'games'; games: LibraryGame[] }
  | {
      type: 'done'
      imported: number
      failed: boolean
      unreachable: AccountPlatform[]
      missing: AccountPlatform[]
      more: boolean
      asOf?: number
    }

export interface ImportSkipped {
  skipped: 'recent' | 'no_account_name'
  retryAfter?: number
}

function parseEvent(line: string): ImportEvent | null {
  try {
    const event = JSON.parse(line) as { type?: unknown } | null
    return event && (event.type === 'start' || event.type === 'games' || event.type === 'done') ? (event as ImportEvent) : null
  } catch {
    return null
  }
}

export async function readImportStream(body: ReadableStream<Uint8Array>, onEvent: (event: ImportEvent) => void): Promise<boolean> {
  const reader = body.getReader()
  const decoder = new TextDecoder()
  let buffer = ''
  let done = false
  const take = (line: string) => {
    const event = line.trim() ? parseEvent(line) : null
    if (!event) return
    if (event.type === 'done') done = true
    onEvent(event)
  }
  for (;;) {
    let chunk: ReadableStreamReadResult<Uint8Array>
    try {
      chunk = await reader.read()
    } catch {
      return done
    }
    if (chunk.done) break
    buffer += decoder.decode(chunk.value, { stream: true })
    const lines = buffer.split('\n')
    buffer = lines.pop() ?? ''
    lines.forEach(take)
  }
  take(buffer)
  return done
}
