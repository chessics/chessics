import type { SupabaseClient } from '@supabase/supabase-js'

export interface EarlyUser {
  userId: string | null
  verified: Promise<void>
  confirmed: Promise<boolean>
}

export async function earlyUser(supabase: Pick<SupabaseClient, 'auth'>): Promise<EarlyUser> {
  const {
    data: { session },
  } = await supabase.auth.getSession()
  const userId = session?.user.id ?? null
  if (!userId) return { userId: null, verified: rejected(), confirmed: Promise.resolve(false) }
  const verified = supabase.auth.getUser().then(({ data }) => {
    if (data.user?.id !== userId) throw new Error('the auth server did not confirm the session user')
  })
  return { userId, verified, confirmed: verified.then(() => true, () => false) }
}

function rejected(): Promise<void> {
  const none = Promise.reject(new Error('no session'))
  none.catch(() => undefined)
  return none
}
