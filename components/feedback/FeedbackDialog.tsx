'use client'

import { ImagePlus, X } from 'lucide-react'
import { useEffect, useId, useRef, useState } from 'react'
import ContactLink from '@/components/layout/ContactLink'
import { isEmail, MAX_MESSAGE, type FeedbackAbout } from '@/lib/feedback/message'
import { shrinkImage } from '@/lib/feedback/shrink-image'
import { useScrollLock } from '@/lib/scroll-lock'
import { loadClient } from '@/lib/supabase/lazy-client'
import PinnedBoard from './PinnedBoard'
import '@/components/layout/settings.css'
import './feedback.css'

type Problem = 'empty' | 'email' | 'picture' | 'account' | 'limit' | 'failed'

const PROBLEM: Record<Exclude<Problem, 'limit' | 'failed'>, string> = {
  empty: 'Write what happened, then send.',
  email: 'Enter an email like name@example.com, or leave it empty.',
  picture: 'That picture couldn’t be read. Choose a PNG or JPEG.',
  account: 'Sign in to add a picture.',
}

export default function FeedbackDialog({ open, onClose, about, title, ask, signedIn: told }: {
  open: boolean
  onClose: () => void
  about: FeedbackAbout
  title?: string
  ask?: string
  signedIn?: boolean
}) {
  const board = about.board
  const heading = title ?? (board ? 'Report a problem' : 'Feedback')
  const id = useId()
  const dialog = useRef<HTMLDialogElement>(null)
  const box = useRef<HTMLTextAreaElement>(null)
  const address = useRef<HTMLInputElement>(null)
  const file = useRef<HTMLInputElement>(null)
  const done = useRef<HTMLButtonElement>(null)
  const [message, setMessage] = useState('')
  const [email, setEmail] = useState('')
  const [picture, setPicture] = useState<string | null>(null)
  const [problem, setProblem] = useState<Problem | null>(null)
  const [state, setState] = useState<'writing' | 'sending' | 'sent'>('writing')
  const [found, setFound] = useState(false)
  const signedIn = told ?? found
  const [pictureLeftOut, setPictureLeftOut] = useState(false)
  useScrollLock(open)

  useEffect(() => {
    if (told !== undefined || !open) return
    let gone = false
    void loadClient()
      .then((client) => client?.auth.getSession())
      .then((res) => { if (!gone) setFound(!!res?.data.session) })
      .catch(() => {})
    return () => { gone = true }
  }, [told, open])

  useEffect(() => {
    const el = dialog.current
    if (!el) return
    if (open && !el.open) {
      el.showModal()
      box.current?.focus()
    }
    if (!open && el.open) el.close()
  }, [open])

  const latest = useRef(onClose)
  latest.current = onClose
  const sending = useRef(send)
  sending.current = send
  useEffect(() => {
    const el = dialog.current
    if (!el) return
    const cancelled = (e: Event) => {
      if (e.target !== el) return
      e.preventDefault()
      latest.current()
    }
    const closed = () => latest.current()
    const keep = (e: KeyboardEvent) => {
      e.stopPropagation()
      if (e.key !== 'Enter' || e.repeat || !(e.metaKey || e.ctrlKey) || e.target !== box.current) return
      e.preventDefault()
      sending.current()
    }
    el.addEventListener('cancel', cancelled)
    el.addEventListener('close', closed)
    el.addEventListener('keydown', keep)
    return () => {
      el.removeEventListener('cancel', cancelled)
      el.removeEventListener('close', closed)
      el.removeEventListener('keydown', keep)
    }
  }, [])

  useEffect(() => {
    if (state === 'sent') done.current?.focus()
  }, [state])

  useEffect(() => {
    if (open || state !== 'sent') return
    setMessage('')
    setPicture(null)
    setState('writing')
  }, [open, state])

  async function attach(from: Blob | null | undefined) {
    if (!from) return
    if (!signedIn) return setProblem('account')
    const shot = await shrinkImage(from)
    setPicture((had) => shot ?? had)
    setProblem(shot ? null : 'picture')
  }

  async function send() {
    if (state === 'sending') return
    if (!message.trim()) {
      setProblem('empty')
      return box.current?.focus()
    }
    if (email.trim() && !isEmail(email.trim())) {
      setProblem('email')
      return address.current?.focus()
    }
    setProblem(null)
    setState('sending')
    try {
      const res = await fetch('/api/feedback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message,
          email: email.trim() || null,
          page: window.location.pathname,
          facts: about.facts?.join('\n') ?? null,
          fen: board?.fen ?? null,
          screenshot: picture,
          screen: `${window.innerWidth} × ${window.innerHeight}`,
        }),
      })
      if (res.ok) setPictureLeftOut(((await res.json().catch(() => null)) as { pictureLeftOut?: boolean } | null)?.pictureLeftOut === true)
      setState(res.ok ? 'sent' : 'writing')
      if (!res.ok) setProblem(res.status === 429 ? 'limit' : 'failed')
    } catch {
      setState('writing')
      setProblem('failed')
    }
  }

  return (
    <dialog
      ref={dialog}
      className="settings-dialog feedback-dialog"
      aria-labelledby={`${id}title`}
      onClick={(e) => { if (e.target === e.currentTarget) onClose() }}
    >
      {open && (
        <div className="settings-frame">
          <header className="settings-header">
            <h2 id={`${id}title`}>{state === 'sent' ? 'Sent' : heading}</h2>
            <button type="button" className="settings-close" onClick={onClose} aria-label="Close"><X size={18} aria-hidden /></button>
          </header>
          {state === 'sent' ? (
            <div className="feedback-sent" role="status">
              <p>Thank you. It went straight to the person who runs Chessics.{pictureLeftOut && ' Your picture wasn’t sent, because today’s limit was reached.'}</p>
              <button ref={done} type="button" className="feedback-send" onClick={onClose}>Done</button>
            </div>
          ) : (
            <form
              className="feedback-form"
              noValidate
              onSubmit={(e) => { e.preventDefault(); void send() }}
              onPaste={(e) => {
                const pasted = Array.from(e.clipboardData.files).find((f) => f.type.startsWith('image/'))
                if (!pasted) return
                e.preventDefault()
                void attach(pasted)
              }}
            >
              <div className="feedback-note" data-board={board ? '' : undefined}>
                {board && (
                  <figure>
                    <PinnedBoard board={board} />
                    <figcaption>Sent with your note</figcaption>
                  </figure>
                )}
                <div className="feedback-field">
                  <label htmlFor={`${id}note`}>{ask ?? (board ? 'What’s wrong here?' : 'What’s broken, confusing or missing?')}</label>
                  <textarea
                    id={`${id}note`}
                    ref={box}
                    value={message}
                    maxLength={MAX_MESSAGE}
                    rows={board ? 6 : 5}
                    aria-invalid={problem === 'empty' || undefined}
                    aria-describedby={problem ? `${id}problem` : `${id}goes`}
                    onChange={(e) => { setMessage(e.target.value); if (problem === 'empty') setProblem(null) }}
                  />
                </div>
              </div>

              {!signedIn && (
                <div className="feedback-field">
                  <label htmlFor={`${id}email`}>Your email, if you want an answer</label>
                  <input
                    id={`${id}email`}
                    ref={address}
                    type="email"
                    autoComplete="email"
                    placeholder="name@example.com"
                    value={email}
                    aria-invalid={problem === 'email' || undefined}
                    aria-describedby={problem === 'email' ? `${id}problem` : undefined}
                    onChange={(e) => { setEmail(e.target.value); if (problem === 'email') setProblem(null) }}
                  />
                </div>
              )}

              <div className="feedback-foot">
                {picture ? (
                  <div className="feedback-picture">
                    {/* eslint-disable-next-line @next/next/no-img-element -- a picture from this device */}
                    <img src={picture} alt="Your screenshot" />
                    <button type="button" onClick={() => { setPicture(null); file.current?.focus() }}>Remove<span className="sr-only"> the screenshot</span></button>
                  </div>
                ) : signedIn && (
                  <label className="feedback-attach">
                    <input ref={file} type="file" accept="image/*" onChange={(e) => { void attach(e.target.files?.[0]); e.target.value = '' }} />
                    <ImagePlus size={16} aria-hidden />
                    Add a screenshot
                  </label>
                )}
                <button type="submit" className="feedback-send" aria-disabled={state === 'sending' || undefined}>
                  {state === 'sending' ? 'Sending' : 'Send'}
                </button>
              </div>

              <p className="feedback-problem" id={`${id}problem`} role="alert" data-near={problem ?? undefined}>
                {problem === null ? null
                  : problem === 'limit' ? <>That’s a lot of notes in an hour. Send this one later, or email <ContactLink />.</>
                  : problem === 'failed' ? <>Not sent. Check your connection and try again, or email <ContactLink />.</>
                  : PROBLEM[problem]}
              </p>
              <p className="feedback-goes" id={`${id}goes`}>
                The page you’re on, your browser and your screen size go with it.{signedIn && ' Any answer comes to your account’s email.'}
              </p>
            </form>
          )}
        </div>
      )}
    </dialog>
  )
}
