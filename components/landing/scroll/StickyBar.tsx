'use client'

import { useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { saveGuestSession, STORAGE_MESSAGE, type Platform } from '@/components/landing/GuestAnalysis'
import { CHESS_USERNAME_FIELD, chessUsernameText } from '@/lib/forms/chess-username-field'
import { CTA_EVENT } from './cta'
import s from './story.module.css'

export default function StickyBar() {
  const router = useRouter()
  const [show, setShow] = useState(false)
  const [platform, setPlatform] = useState<Platform>('chess.com')
  const [username, setUsername] = useState('')
  const [error, setError] = useState('')
  const input = useRef<HTMLInputElement>(null)
  const bar = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const hero = document.querySelector('[aria-labelledby="landing-title"]')
    const close = document.querySelector('[data-close-form]')
    if (!hero || typeof IntersectionObserver === 'undefined') return
    let heroOn = true
    let closeOn = false
    const update = () => setShow(!heroOn && !closeOn)
    const io = new IntersectionObserver((es) => {
      for (const e of es) {
        if (e.target === hero) heroOn = e.isIntersecting
        else closeOn = e.isIntersecting
      }
      update()
    }, { rootMargin: '0px 0px -12% 0px' })
    io.observe(hero)
    if (close) io.observe(close)
    return () => io.disconnect()
  }, [])

  useEffect(() => {
    const on = () => {
      const close = document.querySelector<HTMLElement>('[data-close-form]')
      if (close && close.getBoundingClientRect().top < window.innerHeight) {
        close.querySelector<HTMLInputElement>('input')?.focus()
        return
      }
      setShow(true)
      window.setTimeout(() => input.current?.focus({ preventScroll: true }), 60)
    }
    window.addEventListener(CTA_EVENT, on)
    return () => window.removeEventListener(CTA_EVENT, on)
  }, [])

  useEffect(() => {
    if (!bar.current) return
    if (show) bar.current.removeAttribute('inert')
    else bar.current.setAttribute('inert', '')
    const html = document.documentElement
    if (show) html.style.scrollPaddingTop = `${bar.current.offsetHeight + 8}px`
    else html.style.removeProperty('scroll-padding-top')
    return () => { html.style.removeProperty('scroll-padding-top') }
  }, [show])

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!username.trim()) { input.current?.focus(); return }
    if (!saveGuestSession(username, platform)) { setError(STORAGE_MESSAGE); return }
    router.push('/analyzing')
  }

  const name = platform === 'chess.com' ? 'Chess.com' : 'Lichess'
  return (
    <div ref={bar} className={s.bar} data-show={show || undefined} aria-hidden={!show || undefined}>
      <a href="#landing-title" className={s.barMark} aria-label="Chessics, back to the top">chessics</a>
      <form className={s.barForm} onSubmit={submit} aria-label="Analyze your games">
        <div className={s.barToggle} role="group" aria-label="Platform">
          {(['chess.com', 'lichess'] as const).map((p) => (
            <button key={p} type="button" aria-pressed={platform === p} onClick={() => setPlatform(p)}>{p === 'chess.com' ? 'Chess.com' : 'Lichess'}</button>
          ))}
        </div>
        <select className={s.barSelect} value={platform} onChange={(e) => setPlatform(e.target.value as Platform)} aria-label="Platform">
          <option value="chess.com">Chess.com</option>
          <option value="lichess">Lichess</option>
        </select>
        <input
          ref={input}
          {...CHESS_USERNAME_FIELD}
          className={s.barInput}
          value={username}
          onChange={(e) => { setUsername(e.target.value); if (e.target.value.includes('.')) setPlatform('chess.com') }}
          placeholder={chessUsernameText(`Your ${name} username`)}
          aria-label={chessUsernameText(`${name} username`)}
        />
        <button type="submit" className={s.barButton} aria-label="Analyze 10 games">Analyze<span className={s.barWide}> 10 games</span></button>
      </form>
      {error && <p role="alert" className={s.barError}>{error}</p>}
    </div>
  )
}
