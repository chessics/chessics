'use client'

import { usePathname } from 'next/navigation'
import { isSection, type SectionId } from '@/lib/settings/sections'
import SettingsView from './SettingsView'

export default function SettingsPage({ base, signedIn, linkedAccounts }: { base: string; signedIn: boolean; linkedAccounts: boolean }) {
  const last = usePathname()?.slice(base.length + 1)
  const section: SectionId | null = isSection(last) ? last : null
  return (
    <div className="set-page">
      <h1 className="editorial-title">Settings</h1>
      <SettingsView
        section={section}
        onSection={(id) => window.history.pushState(null, '', id ? `${base}/${id}` : base)}
        signedIn={signedIn}
        linkedAccounts={linkedAccounts}
      />
    </div>
  )
}
