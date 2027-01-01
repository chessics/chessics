import { publicPageMetadata } from '@/lib/public-page-metadata'
import { HOME_TITLE, homeJsonLd, jsonLdScript, SITE_DESCRIPTION } from '@/lib/site'
import Link from 'next/link'
import Gallery from '@/components/landing/Gallery'
import GuestAnalysis from '@/components/landing/GuestAnalysis'
import styles from '@/components/landing/landing.module.css'
import ScrollStory from '@/components/landing/scroll/ScrollStory'
import * as ReactDOM from 'react-dom'

const HEADLINE_FONT = '/fonts/eb-garamond-latin.woff2'

export const metadata = {
  ...publicPageMetadata('/', HOME_TITLE, SITE_DESCRIPTION),
  verification: { other: { 'msvalidate.01': '851CD44BE65AAC30CCD538C7DD9567A8' } },
}

export default function LandingPage() {
  ReactDOM.preload?.(HEADLINE_FONT, { as: 'font', type: 'font/woff2', crossOrigin: 'anonymous' })
  return (
    <main className={styles.page}>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdScript(homeJsonLd()) }} />
      <section className={styles.hero} aria-labelledby="landing-title">
        <Gallery />

        <header className={styles.top}>
          <Link href="/" className={styles.logo} aria-label="Chessics home">chessics</Link>
          <nav aria-label="Main navigation">
            <Link href="/about">How it works</Link>
            <Link href="/login" className={styles.signIn}>Sign in</Link>
            <Link href="/signup" className={styles.signUp}>Create account</Link>
          </nav>
        </header>

        <div className={styles.band}>
          <div className={styles.intro}>
            <h1 id="landing-title">Find the move behind the blunder.</h1>
            <p className={styles.subhead}>Chessics finds the earlier move where your losses begin, then trains you on it.</p>
          </div>
          <GuestAnalysis />
        </div>
      </section>

      <ScrollStory />
    </main>
  )
}
