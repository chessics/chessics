import Link from 'next/link'
import GuestAnalysis from '@/components/landing/GuestAnalysis'
import FeedbackButton from '@/components/feedback/FeedbackButton'
import SourceLink from '@/components/layout/SourceLink'
import s from './close.module.css'

const PAINTING = [1280, 1920, 2880].map((w) => `/landing/eakins-desktop-${w}.webp ${w}w`).join(', ')
const PAINTING_AVIF = [1280, 1920, 2880].map((w) => `/landing/eakins-desktop-${w}.avif ${w}w`).join(', ')
const PAINTING_PHONE = [640, 960, 1280].map((w) => `/landing/eakins-phone-${w}.webp ${w}w`).join(', ')
const PAINTING_PHONE_AVIF = [640, 960, 1280].map((w) => `/landing/eakins-phone-${w}.avif ${w}w`).join(', ')

export default function CloseSection({ title = 'See where your games turn.', tenOnly = false, oneOnly = false }: { title?: string; tenOnly?: boolean; oneOnly?: boolean }) {
  return (
    <section className={s.close} data-section="close" aria-labelledby="close-title">
      <div className={s.closeArt} aria-hidden="true">
        <div className={s.closePic}>
          <picture>
            <source media="(max-width: 760px)" type="image/avif" sizes="100vw" srcSet={PAINTING_PHONE_AVIF} />
            <source media="(max-width: 760px)" type="image/webp" sizes="100vw" srcSet={PAINTING_PHONE} />
            <source type="image/avif" sizes="100vw" srcSet={PAINTING_AVIF} />
            {/* eslint-disable-next-line @next/next/no-img-element -- the hero's art-directed picture */}
            <img src="/landing/eakins-desktop-1920.webp" srcSet={PAINTING} sizes="100vw" alt="" loading="lazy" decoding="async" draggable={false} />
          </picture>
        </div>
      </div>
      <div className={s.closeInner}>
        <h2 id="close-title" className={s.closeTitle}>{title}</h2>
        <div className={s.closeForm} data-close-form="">
          <GuestAnalysis tenOnly={tenOnly} oneOnly={oneOnly} />
        </div>
      </div>
      <Footer />
    </section>
  )
}

export function Footer() {
  return (
    <footer className={s.footer}>
      <span className={s.footerMark}>chessics</span>
      <nav aria-label="Footer">
        <Link href="/game-review">Free game review</Link>
        <Link href="/analyze-chess-games">Analyze many games</Link>
        <Link href="/hanging-pieces">Hanging pieces</Link>
        <Link href="/where-chess-games-are-lost">Where games are lost</Link>
        <Link href="/guides/what-is-a-miss-in-chess">What is a miss?</Link>
        <Link href="/guides/chess-com-insights">Chess.com Insights</Link>
        <Link href="/download-chess-games">Download your games</Link>
        <Link href="/about">How it works</Link>
        <Link href="/privacy">Privacy</Link>
        <FeedbackButton>Feedback</FeedbackButton>
        <Link href="/signup">Create account</Link>
        <Link href="/login">Sign in</Link>
        <span className={s.footerSource}><SourceLink /></span>
      </nav>
      <p>Free software under the AGPL. Not affiliated with Chess.com or Lichess.</p>
    </footer>
  )
}
