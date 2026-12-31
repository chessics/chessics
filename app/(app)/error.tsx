'use client'

import FeedbackButton from '@/components/feedback/FeedbackButton'
import StatusPage, { PRIMARY_CLASS, StartPageLink, errorReference, primaryStyle } from '@/components/layout/StatusPage'

export default function AppErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <StatusPage
      frame="inset"
      headline="Something went wrong"
      sentence="This page could not be shown just now."
      reference={errorReference(error.digest)}
    >
      <button type="button" onClick={reset} className={PRIMARY_CLASS} style={primaryStyle}>
        Try again
      </button>
      <StartPageLink />
      <FeedbackButton
        title="Report a problem"
        ask="What were you doing when it happened?"
        about={() => ({ facts: [`Error page, reference ${errorReference(error.digest) ?? 'none'}`] })}
        className="text-sm"
        style={{ color: 'var(--text)', textDecoration: 'underline', textUnderlineOffset: 3 }}
      >
        Report a problem
      </FeedbackButton>
    </StatusPage>
  )
}
