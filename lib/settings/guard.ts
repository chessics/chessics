import { NextResponse, type NextRequest } from 'next/server'
import type { SupabaseClient, User } from '@supabase/supabase-js'
import { checkLimits, tooManyRequests, userKey, type RateRule } from '@/lib/ratelimit'
import { createClient } from '@/lib/supabase/server'
import { createServiceClient } from '@/lib/supabase/service'

export type Guarded = { supabase: SupabaseClient; user: User; refused?: undefined } | { refused: NextResponse }

export async function guard(rule: RateRule | null): Promise<Guarded> {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { refused: NextResponse.json({ error: 'unauthorized' }, { status: 401 }) }
  if (rule) {
    const limit = await checkLimits([{ rule, key: userKey(user.id) }])
    if (!limit.allowed) return { refused: tooManyRequests(limit) }
  }
  return { supabase, user }
}

export async function readBody(req: NextRequest): Promise<Record<string, unknown> | null> {
  try {
    const body: unknown = await req.json()
    return typeof body === 'object' && body !== null && !Array.isArray(body) ? (body as Record<string, unknown>) : null
  } catch {
    return null
  }
}

export const refuse = (error: string, status: number) => NextResponse.json({ error }, { status })

export async function provePassword(supabase: SupabaseClient, user: User, password: unknown): Promise<'ok' | 'wrong' | 'unavailable'> {
  if (typeof password !== 'string' || password === '' || !user.email) return 'wrong'
  let answer: Awaited<ReturnType<SupabaseClient['auth']['signInWithPassword']>>
  try {
    answer = await createServiceClient().auth.signInWithPassword({ email: user.email, password })
  } catch (err) {
    console.error('[settings] no service client:', err instanceof Error ? err.message : err)
    return 'unavailable'
  }
  const { data, error } = answer
  if (!error) {
    if (data.user?.id !== user.id || !data.session) return 'wrong'
    const { access_token, refresh_token } = data.session
    const { error: kept } = await supabase.auth.setSession({ access_token, refresh_token })
    return kept ? 'unavailable' : 'ok'
  }
  if (error.status && error.status < 500 && error.status !== 429) return 'wrong'
  return 'unavailable'
}

export function passwordRefusal(proof: 'wrong' | 'unavailable'): NextResponse {
  return proof === 'wrong' ? refuse('wrong_password', 403) : refuse('try_again', 503)
}
