import type { Metadata } from 'next'
import { HOME_TITLE, SITE_DESCRIPTION, SITE_NAME, jsonLdScript, siteJsonLd, siteUrl } from '@/lib/site'
import PageAnalytics from '@/components/layout/PageAnalytics'
import * as ReactDOM from 'react-dom'
import './fonts.css'
import './globals.css'
import './preferences.css'
import { THEME_BOOT_SCRIPT } from '@/lib/theme'
import { PREFS_BOOT_SCRIPT } from '@/lib/settings/prefs'

export const metadata: Metadata = {
  metadataBase: siteUrl(),
  title: {
    default: HOME_TITLE,
    template: `%s · ${SITE_NAME}`,
  },
  description: SITE_DESCRIPTION,
  applicationName: SITE_NAME,
  openGraph: {
    type: 'website',
    siteName: SITE_NAME,
    locale: 'en_US',
  },
  twitter: {
    card: 'summary_large_image',
  },
}

const BODY_FONT = '/fonts/geist-latin.woff2'

export default function RootLayout({ children }: { children: React.ReactNode }) {
  ReactDOM.preload?.(BODY_FONT, { as: 'font', type: 'font/woff2', crossOrigin: 'anonymous' })
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_BOOT_SCRIPT }} />
        <script dangerouslySetInnerHTML={{ __html: PREFS_BOOT_SCRIPT }} />
      </head>
      <body>
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdScript(siteJsonLd()) }} />
        {children}
        <PageAnalytics />
      </body>
    </html>
  )
}
