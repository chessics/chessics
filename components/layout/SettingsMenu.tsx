'use client'

import { Settings } from 'lucide-react'
import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import dynamic from 'next/dynamic'
import { usePathname } from 'next/navigation'

const loadDialog = () => import('./SettingsDialog')
const SettingsDialog = dynamic(loadDialog, { ssr: false })

export default function SettingsMenu({
  variant = 'icon',
  linkedAccounts = false,
  signedIn = false,
}: {
  variant?: 'icon' | 'sidebar'
  linkedAccounts?: boolean
  signedIn?: boolean
}) {
  const inSidebar = variant === 'sidebar'
  const here = /^\/settings(\/|$)/.test(usePathname() ?? '')
  const [open, setOpen] = useState(false)
  const [opened, setOpened] = useState(false)
  const [mounted, setMounted] = useState(false)
  useEffect(() => setMounted(true), [])

  return (
    <>
      <button
        type="button"
        onClick={() => { if (here) return; setOpened(true); setOpen(true) }}
        onPointerEnter={() => void loadDialog()}
        onFocus={() => void loadDialog()}
        aria-label={inSidebar ? undefined : 'Settings'}
        aria-haspopup={here ? undefined : 'dialog'}
        aria-current={here ? 'page' : undefined}
        title={inSidebar ? undefined : 'Settings'}
        className={
          inSidebar
            ? 'inline-flex w-full items-center gap-1.5 px-2 py-2 text-sm transition-colors'
            : 'settings-gear flex items-center justify-center'
        }
        style={{
          ...(inSidebar ? {} : { width: 30, height: 30, border: '1px solid var(--border)' }),
          color: open || here ? 'var(--text)' : 'var(--text-muted)',
          background: open || here ? 'rgb(var(--accent-rgb) / 0.1)' : 'transparent',
          cursor: 'pointer',
        }}
      >
        <Settings size={inSidebar ? 16 : 14} aria-hidden />
        {inSidebar && 'Settings'}
      </button>
      {mounted && opened && createPortal(<SettingsDialog open={open} onClose={() => setOpen(false)} linkedAccounts={linkedAccounts} signedIn={signedIn} />, document.body)}
    </>
  )
}
