import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import SettingsPage from '@/components/settings/SettingsPage'
import { linkedAccountsEnabled } from '@/lib/flags'
import { isSection } from '@/lib/settings/sections'
import { createClient } from '@/lib/supabase/server'

export const metadata: Metadata = { title: 'Settings' }

export default async function Page(props: { params: Promise<{ section?: string[] }> }) {
  const params = await props.params;
  const supabase = await createClient()
  const { data: { session } } = await supabase.auth.getSession()
  const signedIn = !!session
  const [section, more] = params.section ?? []
  if (more !== undefined || (section !== undefined && !isSection(section))) notFound()
  return <SettingsPage base="/settings" signedIn={signedIn} linkedAccounts={signedIn && linkedAccountsEnabled()} />
}
