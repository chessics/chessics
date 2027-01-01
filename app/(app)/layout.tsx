import type { Metadata } from 'next'
import Topbar from '@/components/layout/Topbar'
import Sidebar from '@/components/layout/Sidebar'
import { createClient } from '@/lib/supabase/server'
import PrefsSync from '@/components/settings/PrefsSync'
import { NOT_IN_SEARCH } from '@/lib/site'
import { chaptersEnabled, linkedAccountsEnabled } from '@/lib/flags'

export const metadata: Metadata = NOT_IN_SEARCH

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const supabase = await createClient()
  const {
    data: { session },
  } = await supabase.auth.getSession()

  const linkedAccounts = !!session && linkedAccountsEnabled()

  return (
    <div className="min-h-screen flex flex-col" style={{ background: 'var(--bg)' }}>
      <PrefsSync accountId={session?.user.id ?? null} remote={session?.user.user_metadata?.prefs ?? null} />
      <Topbar signedIn={!!session} linkedAccounts={linkedAccounts} />
      <div className="flex flex-1 flex-col sm:flex-row">
        <Sidebar linkedAccounts={linkedAccounts} signedIn={!!session} course={chaptersEnabled()} />
        <main className="flex-1 min-w-0 p-4 sm:p-6 overflow-auto [--review-scroll-inset:3.5rem]">
          {children}
        </main>
      </div>
    </div>
  )
}
