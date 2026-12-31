'use client'

import dynamic from 'next/dynamic'
import { useEffect, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import type { FeedbackAbout } from '@/lib/feedback/message'

const loadForm = () => import('./FeedbackDialog')
const FeedbackDialog = dynamic(loadForm, { ssr: false })

export default function FeedbackButton({ about, title, ask, signedIn = false, children, ...button }: {
  about?: () => FeedbackAbout
  title?: string
  ask?: string
  signedIn?: boolean
  children: ReactNode
} & Pick<React.ButtonHTMLAttributes<HTMLButtonElement>, 'className' | 'style' | 'aria-label'> & { tip?: string }) {
  const { tip, ...rest } = button
  const [opened, setOpened] = useState<FeedbackAbout | null>(null)
  const [open, setOpen] = useState(false)
  const [mounted, setMounted] = useState(false)
  useEffect(() => setMounted(true), [])
  return (
    <>
      <button
        type="button"
        {...rest}
        title={tip}
        aria-haspopup="dialog"
        onPointerEnter={() => void loadForm()}
        onFocus={() => void loadForm()}
        onClick={() => {
          setOpened(about?.() ?? {})
          setOpen(true)
        }}
      >
        {children}
      </button>
      {mounted && opened && createPortal(<FeedbackDialog open={open} onClose={() => setOpen(false)} about={opened} title={title} ask={ask} signedIn={signedIn} />, document.body)}
    </>
  )
}
