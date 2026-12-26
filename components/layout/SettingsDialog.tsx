'use client'

import { Maximize2, X } from 'lucide-react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useId, useRef, useState } from 'react'
import SettingsView from '@/components/settings/SettingsView'
import { useScrollLock } from '@/lib/scroll-lock'
import type { SectionId } from '@/lib/settings/sections'
import './settings.css'

const IN_WINDOW = 'settingsWindow'

export default function SettingsDialog({
  open,
  onClose,
  linkedAccounts = false,
  signedIn = false,
}: {
  open: boolean
  onClose: () => void
  signedIn?: boolean
  linkedAccounts?: boolean
}) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const [section, setSection] = useState<SectionId | null>(null)
  const headingId = useId()
  const heading = useRef<HTMLHeadingElement>(null)
  const router = useRouter()
  useScrollLock(open)

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return
    if (open && !dialog.open) {
      dialog.showModal()
      heading.current?.focus()
    }
    if (!open && dialog.open) dialog.close()
  }, [open])

  const onCloseRef = useRef(onClose)
  onCloseRef.current = onClose
  const closeRef = useRef(onClose)
  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return
    const closed = () => onCloseRef.current()
    const cancelled = (e: Event) => {
      e.preventDefault()
      closeRef.current()
    }
    dialog.addEventListener('close', closed)
    dialog.addEventListener('cancel', cancelled)
    return () => {
      dialog.removeEventListener('close', closed)
      dialog.removeEventListener('cancel', cancelled)
    }
  }, [])

  const sectionRef = useRef(section)
  sectionRef.current = section
  useEffect(() => {
    if (!open) return
    const enter = () => window.history.pushState({ ...window.history.state, [IN_WINDOW]: true }, '')
    if (!window.history.state?.[IN_WINDOW]) enter()
    const back = () => {
      if (window.history.state?.[IN_WINDOW]) return
      if (sectionRef.current !== null && window.matchMedia('(max-width: 639px)').matches) {
        setSection(null)
        enter()
      } else onCloseRef.current()
    }
    window.addEventListener('popstate', back)
    return () => window.removeEventListener('popstate', back)
  }, [open])

  function close() {
    onClose()
    if (window.history.state?.[IN_WINDOW]) window.history.back()
  }
  closeRef.current = close

  return (
    <dialog
      ref={dialogRef}
      className="settings-dialog"
      aria-labelledby={headingId}
      onClick={(e) => {
        if (e.target === e.currentTarget) close()
      }}
      onClickCapture={(e) => {
        const link = (e.target as Element).closest?.('a[href]')
        const href = link?.getAttribute('href')
        if (!href?.startsWith('/') || link!.getAttribute('target') === '_blank' || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
        e.preventDefault()
        e.stopPropagation()
        if (href === window.location.pathname) return close()
        onClose()
        router.replace(href)
      }}
    >
      {open && (
        <div className="settings-frame">
          <header className="settings-header">
            <h2 id={headingId} ref={heading} tabIndex={-1} className="focus-landing">Settings</h2>
            <div className="settings-header-actions">
              <Link href={section ? `/settings/${section}` : '/settings'} className="settings-close" aria-label="Open settings as a page" title="Open as a page">
                <Maximize2 size={15} aria-hidden />
              </Link>
              <button type="button" className="settings-close" onClick={close} aria-label="Close settings">
                <X size={18} aria-hidden />
              </button>
            </div>
          </header>
          <SettingsView section={section} onSection={setSection} signedIn={signedIn} linkedAccounts={linkedAccounts} />
        </div>
      )}
    </dialog>
  )
}
